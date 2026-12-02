import { setTimeout as sleep } from 'node:timers/promises';
import { Browser, Page } from 'puppeteer';
import PluginStealth from 'puppeteer-extra-plugin-stealth';
import puppeteer from 'puppeteer-extra';
import jsqr from 'jsqr';
import qrcode from 'qrcode-terminal';
import cron from 'node-cron';
import { Log } from './log.js';
import { loadConfig, saveConfig } from './config.js';
import { enterVerificationCode, getDMChannelsList, getUserInfo, getVerificationOptions, isValidTikTokId, isVerificationModalOpen, selectVerificationOption, sendMessage } from './tiktok.js';
import { ANSI_BLUE, ANSI_NC, QR_CODE_CANVAS_SELECTOR, TIKTOK_PAGE_LOGIN_QR } from './constants.js';
import { createInterface } from 'node:readline/promises';
import { rmSync } from 'node:fs';

async function bootstrap() {
    puppeteer.use(PluginStealth());

    if (process.argv.length < 3) {
        showUsage();
        return;
    }

    let browser, page, cleanBrowserAfter = false;
    let config = loadConfig();

    const [command, ...args] = process.argv.slice(2);

    if (needsBrowser(command, args)) {
        browser = await puppeteer.launch({
                headless: config.browser.headless,
                userDataDir: config.browser.userDataDir,
                width: config.browser.width,
                height: config.browser.height,
            });
        page = await browser.newPage();
        cleanBrowserAfter = true;
    }

    async function cleanup() {
        if (!cleanBrowserAfter) return;
        if (page && page instanceof Page && !page.isClosed?.()) await page.close();
        if (browser && browser instanceof Browser) await browser.close();
    }

    process.on('exit', async () => {
        await cleanup();
    });

    switch (command) {
        case 'login': {
            let uinfo;
            if ((uinfo = await getUserInfo(browser, page))) {
                Log.success("You're already logged on TikTok. Logged in as %s (%s)", uinfo.username, uinfo.user_id);
                break;
            }

            Log.info('You are not logged in on TikTok, trying to get login QR code, please wait...');

            await page.goto(TIKTOK_PAGE_LOGIN_QR);
            await page.waitForSelector(QR_CODE_CANVAS_SELECTOR);

            const { data, width, height } = await page.$eval(
                QR_CODE_CANVAS_SELECTOR,
                (canvas) => {
                    const ctx = canvas.getContext('2d');
                    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    return {
                        data: Array.from(img.data),
                        width: img.width,
                        height: img.height
                    };
                }
            );
            const code = jsqr(Uint8ClampedArray.from(data), width, height);
            if (!code) {
                Log.error('Failed to get login QR code image, this usually does not happen...');
                break;
            }

            Log.info('Point your phone camera to the QR code below and accept the login request on TikTok');
            qrcode.generate(code.data, { small: true });
            Log.warn('You have 60s to accept the login request');

            const start = Date.now();
            let verificationRequired = false;

            while (!uinfo?.user_id && Date.now() - start <= 60_000) {
                if (verificationRequired = await isVerificationModalOpen(page)) break;
                uinfo = await getUserInfo(browser, page);
                await sleep(5_000);
            }

            if (verificationRequired) {
                const verificationOptions = await getVerificationOptions(page);
                const rl = createInterface({
                    input: process.stdin,
                    output: process.stdout
                });

                Log.warn('Verification required to log in. Select one of the verification methods below');

                let optionAnswer, option;
                do {
                    verificationOptions.forEach((vop, index) =>
                        Log.info('  %d. %s (%s)', index + 1, vop.method, vop.detail));

                    optionAnswer = await rl.question(ANSI_BLUE + '(?) Enter the desired verification option: ' + ANSI_NC);
                    option = parseInt(optionAnswer, 10);

                    if (isNaN(option) || option > verificationOptions.length)
                        Log.warn('You need to select a valid verification method');
                    else break;
                } while (true);

                const optionIndex = option - 1;
                const vop = verificationOptions[optionIndex];

                Log.info('Verification code will be sent to you using the method %s (%s)', vop.method, vop.detail);

                const verificationSelectionResult = await selectVerificationOption(page, optionIndex);
                if (!verificationSelectionResult.ok) {
                    Log.error('Failed to select verification option:', verificationSelectionResult.error);
                    break;
                }

                let codeAnswer;
                do {
                    codeAnswer = await rl.question(ANSI_BLUE + '(?) Enter the 6-digit code: ' + ANSI_NC);

                    if (codeAnswer.length !== 6 || !/^\d+$/.test(codeAnswer))
                        Log.warn('The provided code is invalid. It can only contain numbers and be 6 characters long');
                    else break;
                } while (true);

                Log.info('Trying to complete verification using code "%s" received by user (via %s)', codeAnswer, vop.method);

                const verificationResult = await enterVerificationCode(page, codeAnswer);
                if (!verificationResult.ok) {
                    Log.error('Failed to complete verification:', verificationResult.error);
                    break;
                }

                Log.success('Verification completed! Trying to get user information...');
                uinfo = await getUserInfo(browser, page);
            }

            if (uinfo?.user_id) {
                Log.success('Successfully logged in as %s (%s)', uinfo.username, uinfo.user_id);
            } else {
                Log.error('You either did not log into your account in time or an error occurred');
            }

            break;
        }

        case 'logout': {
            Log.info('Browsing data will be deleted from the "%s" folder', config.browser.userDataDir);
            rmSync(config.browser.userDataDir, { recursive: true, force: true });
            break;
        }

        case 'whoami': {
            const uinfo = await getUserInfo(browser, page);
            if (!uinfo?.user_id) {
                Log.warn('You are not logged in.');
                showUsage();
                break;
            }

            Log.info('Logged in as %s (%s).', uinfo.username, uinfo.user_id);
            break;
        }

        case 'friends': {
            if (args.length <= 0) {
                Log.error('Missing subcommand');
                showUsage();
                break;
            }

            switch (args[0]) {
                case 'add': {
                    const id = args[1];
                    if (!id || !isValidTikTokId(id)) {
                        Log.error('Invalid user id provided. If you does not know the identifier of the friend that you are trying to add, run "friends fetch"');
                        showUsage();
                        break;
                    }
                    if (config.streak.friends.includes(id)) {
                        Log.error('There is already a friend added with the identifier "%s"', id);
                        break;
                    }

                    config.streak.friends.push(id);
                    saveConfig(config);

                    Log.success('User with identifier "%s" was added to the streak list', id);
                    break;
                }

                case 'remove': {
                    const id = args[1];
                    if (!id || !isValidTikTokId(id)) {
                        Log.error('Invalid user id provided. If you does not know the identifier of the friend that you are trying to remove, run "friends list"');
                        showUsage();
                        break;
                    }
                    if (!config.streak.friends.includes(id)) {
                        Log.error('There is no friend already added with the identifier "%s"', id);
                        break;
                    }

                    config = {
                        ...config,
                        streak: {
                            ...config.streak,
                            friends: config.streak.friends.filter((fid) => fid !== id)
                        }
                    };
                    saveConfig(config);

                    Log.success('User with identifier "%s" was removed from the streak list', id);
                    break;
                }

                case 'fetch': {
                    const dmChannels = await getDMChannelsList(page);
                    const friendList = config.streak.friends;

                    dmChannels.forEach((dmChannel, index) => {
                        Log.info(
                            '  %d. %s (%s)%s',
                            index + 1,
                            dmChannel.nickname,
                            dmChannel.id,
                            friendList.some((id) => id === dmChannel.id) ? '(already added)' : ''
                        );
                    });

                    friendList
                        .filter((fid) => !dmChannels.some((dmChannel) => dmChannel.id === fid))
                        .forEach((fid) => {
                            Log.warn('Unknown user identifier (not present in the DM chat list):', fid);
                        });
                    break;
                }

                default: {
                    Log.error('Unknown subcommand:', args[0]);
                    showUsage();
                    break;
                }
            }
            break;
        }

        case 'start': {
            cron.schedule(config.streak.sendAt, async () => {
                const dmChannels = config.streak.friends;

                for (const dmChannel of dmChannels) {
                    Log.info('Trying to send message to user "%s"', dmChannel);

                    try {
                        await sendMessage(page, dmChannel, config.streak.message);
                        Log.success('Message successfully sent to user "%s"', dmChannel);
                    } catch (err) {
                        Log.error('Failed to sent DM message for user with identifier "%s":\n', dmChannel, err instanceof Error ? err.stack : String(err));
                    }

                    await sleep(config.streak.delayBetweenFriends);
                }
            }, { noOverlap: true });
            break;
        }

        default: {
            Log.error('Invalid command:', command);
            showUsage();
            break;
        }
    }

    await cleanup();
}

function showUsage() {
    Log.info(
        `Usage: node ${process.argv[1]} [command]\n` +
        'Commands:\n' +
        '  login                  log into your TikTok account\n' +
        '  logout                 delete data from browser (including your TikTok session)\n' +
        '  whoami                 check if you are logged in\n' +
        '  friends add <user>     add a friend to the streak list\n' +
        '  friends remove <user>  remove a friend from the streak list\n' +
        '  friends fetch          show all friends in the streak list based on TikTok DM channels\n' +
        '  start                  start the automation'
    );
}

function needsBrowser(command, args) {
    switch (command) {
        case 'login':
        case 'whoami':
        case 'start':
            return true;
        case 'friends':
            return args[0] === 'fetch';
        default:
            return false;
    }
}

void bootstrap()
    .catch((err) => {
        Log.error('Something went wrong...');
        Log.error(err instanceof Error ? err.stack : String(err));
    });
