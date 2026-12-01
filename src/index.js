import { setTimeout as sleep } from 'node:timers/promises';
import PluginStealth from 'puppeteer-extra-plugin-stealth';
import puppeteer from 'puppeteer-extra';
import path from 'node:path';
import jsqr from 'jsqr';
import qrcode from 'qrcode-terminal';
import cron from 'node-cron';

const ANSI_RED = '\x1b[031m';
const ANSI_GREEN = '\x1b[032m';
const ANSI_YELLOW = '\x1b[033m';
const ANSI_BLUE = '\x1b[034m';
const ANSI_NC = '\x1b[0m';

const QR_CODE_CANVAS_SELECTOR = '#loginContainer canvas';
const CHAT_MESSAGE_INPUT_SELECTOR = '[contenteditable=true]';
const CHAT_MESSAGE_SEND_SELECTOR = '[aria-label="Send"]'

let browser, page;

// utility methods

async function getUserInfo() {
    const cookies = (await browser.cookies())
        .filter((c) => c.domain.endsWith('tiktok.com'));
    if (cookies.findIndex((c) => c.name === 'sessionid' && c.value) < 0) return null;

    try {
        const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        const res = await fetch('https://www.tiktok.com/passport/web/account/info/?aid=1459', {
            headers: {
                cookie: cookieHeader,
                'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Ubuntu Chromium/37.0.2062.94 Chrome/37.0.2062.94 Safari/537.36'
            }
        });
        const data = await res.json();
        if (data.message !== 'success') return null;

        return data.data;
    } catch (err) {
        return false;
    }
}

// tiktok-related methods
async function login() {
    console.info(ANSI_RED + 'You are not logged in on TikTok, trying to get login QR code, please wait...' + ANSI_NC);

    await page.goto('https://www.tiktok.com/login/qrcode');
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
        console.error(ANSI_RED + 'Failed to get login QR code image, this usualy does not happens...' + ANSI_NC);
        return false;
    }

    console.info(ANSI_BLUE + 'Point your phone camera to the QR code below and accept the login request on TikTok' + ANSI_NC);
    qrcode.generate(code.data, { small: true });
    console.info(ANSI_YELLOW + 'You have 60s to accept the login request' + ANSI_NC);

    const start = Date.now();
    let uinfo;

    while (Date.now() - start <= 60_000) {
        uinfo = await getUserInfo();
        await sleep(3_000);
    }

    if (uinfo?.user_id) {
        console.info(ANSI_GREEN + 'Successfully logged in as %s (%s)' + ANSI_NC, uinfo.username, uinfo.user_id);
        return true;
    } else {
        console.error(ANSI_RED + 'You either did not log into your account in time or an error occurred' + ANSI_NC);
        return false;
    }
}

async function openConversation(uid) {
    await page.goto(`https://www.tiktok.com/messages?u=${uid}`);
}

async function sendMessage(uid, text) {
    await openConversation(uid);

    await page.waitForSelector(CHAT_MESSAGE_INPUT_SELECTOR);
    await page.type(CHAT_MESSAGE_INPUT_SELECTOR, text);

    await page.evaluate((btnSelector) => {
        const el = document.querySelector(btnSelector);
        if (!el) return false;

        el.dispatchEvent(new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            view: window
        }));

        return true;
    }, CHAT_MESSAGE_SEND_SELECTOR);
}

// bootstrap
async function bootstrap() {
    puppeteer.use(PluginStealth());

    browser = await puppeteer.launch({
        headless: false,
        userDataDir: path.resolve('.cache', 'puppeteer'),
        width: 720,
        height: 680,
    });
    page = await browser.newPage();

    let uinfo;
    if (!(uinfo = await getUserInfo())) {
        const loginSuccessful = await login();
        if (!loginSuccessful) {
            console.error(ANSI_RED + 'For the script to work, you must be logged in. Aborting...' + ANSI_NC);
            process.exit(1);
        }
    }

    console.info(ANSI_BLUE + 'Already logged in as %s (%s), skiped login step' + ANSI_NC, uinfo.username, uinfo.user_id);
    //console.info(ANSI_BLUE + 'Setting up daily task' + ANSI_NC);

    //cron.schedule();
}

process.on('exit', async () => {
    await page.close();
    await browser.close();
});

void bootstrap()
    .catch((err) => {
        console.error('Something went wrong...');
        console.error(err instanceof Error ? err.stack : String(err));
    });
