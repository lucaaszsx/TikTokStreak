import { setTimeout as sleep } from 'node:timers/promises';
import PluginStealth from 'puppeteer-extra-plugin-stealth';
import puppeteer from 'puppeteer-extra';
import path from 'node:path';
import jsqr from 'jsqr';
import qrcode from 'qrcode-terminal';
import cron from 'node-cron';
import { Log } from './log.js';
import { loadConfig } from './util.js';
import { getUserInfo } from './tiktok.js';
import { QR_CODE_CANVAS_SELECTOR, TIKTOK_PAGE_LOGIN_QR } from './constants.js';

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
    const browser = await puppeteer.launch({
        headless: config.browser.headless,
        userDataDir: config.browser.userDataDir,
        width: config.browser.width,
        height: config.browser.height,
    });
    const page = await browser.newPage();

    const [command, ...args] = process.argv.slice(2);

    switch (command) {
        case 'login': {
            let uinfo;
            if ((uinfo = await getUserInfo(browser, page))) {
                Log.success("You're already logged on TikTok. Logged in as %s (%s)", uinfo.username, uinfo.user_id);
                return;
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
                return;
            }

            Log.info('Point your phone camera to the QR code below and accept the login request on TikTok');
            qrcode.generate(code.data, { small: true });
            Log.warn('You have 60s to accept the login request');

            const start = Date.now();
            while (!uinfo?.user_id && Date.now() - start <= 60_000) {
                uinfo = await getUserInfo(browser, page);
                await sleep(5_000);
            }

            if (uinfo?.user_id) {
                Log.success('Successfully logged in as %s (%s)', uinfo.username, uinfo.user_id);
            } else {
                Log.error('You either did not log into your account in time or an error occurred');
            }

            break;
        }

        case 'logout': {
            break;
        }

        case 'whoami': {
            break;
        }

        case 'friends': {
            break;
        }

        case 'start': {
            break;
        }

        default: {
            Log.error('Invalid command:', command);
            showUsage();
            return;
        }
    }
}

void bootstrap()
    .catch((err) => {
        Log.error('Something went wrong...');
        Log.error(err instanceof Error ? err.stack : String(err));
    });
