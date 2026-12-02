import { setTimeout as sleep } from 'node:timers/promises';
import PluginStealth from 'puppeteer-extra-plugin-stealth';
import puppeteer from 'puppeteer-extra';
import path from 'node:path';
import jsqr from 'jsqr';
import qrcode from 'qrcode-terminal';
import cron from 'node-cron';
import { Log } from './log.js';
import { loadConfig } from './config.js';
import { enterVerificationCode, getUserInfo, getVerificationOptions, isVerificationModalOpen, selectVerificationOption } from './tiktok.js';
import { ANSI_BLUE, ANSI_NC, QR_CODE_CANVAS_SELECTOR, TIKTOK_PAGE_LOGIN_QR } from './constants.js';
import { createInterface } from 'node:readline/promises';
import { existsSync, rmSync } from 'node:fs';

const NEEDS_BROWSER_OPEN = ['login', 'whoami', 'friends', 'start'];

// bootstrap
function showUsage() {
    Log.info(
        `Usage: node ${process.argv[1]} [command]\n` +
        'Commands:\n' +
        '  login                  log into your TikTok account\n' +
        '  logout                 delete data from browser (including your TikTok session)\n' +
        '  whoami                 check if you are logged in\n' +
        '  friends add <user>     add a friend to the streak list\n' +
        '  friends remove <user>  remove a friend from the streak list\n' +
        '  friends list           show all friends in the streak list\n' +
        '  start                  start the automation'
    );
}

async function bootstrap() {
    puppeteer.use(PluginStealth());

    if (process.argv.length < 3) {
        showUsage();
        return;
    }

    const config = loadConfig();
    let browser, page, cleanBrowserAfter = false;

    const [command, ...args] = process.argv.slice(2);

    if (NEEDS_BROWSER_OPEN.includes(command)) {
        browser = await puppeteer.launch({
                headless: config.browser.headless,
                userDataDir: config.browser.userDataDir,
                width: config.browser.width,
                height: config.browser.height,
            });
        page = await browser.newPage();
        cleanBrowserAfter = true;
    }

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
                Log.error('Failed to get login QR code image, this usualy does not happen...');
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
            Log.info('Browing data will be deleted from the "%s" folder', config.browser.userDataDir);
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
            switch (args[0]) {
                case 'add': {
                    break;
                }
            }
            break;
        }

        case 'start': {
            break;
        }

        default: {
            Log.error('Invalid command:', command);
            showUsage();
            break;
        }
    }

    if (cleanBrowserAfter)
        void cleanup(browser, page);
}

async function cleanup(browser, page) {
    await page.close();
    await browser.close();
}

void bootstrap()
    .catch((err) => {
        Log.error('Something went wrong...');
        Log.error(err instanceof Error ? err.stack : String(err));
    });
