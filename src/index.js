import PluginStealth from 'puppeteer-extra-plugin-stealth';
import puppeteer from 'puppeteer-extra';
import path from 'node:path';
import jsqr from 'jsqr';
import qrcode from 'qrcode-terminal';

const QR_CODE_CANVAS_SELECTOR = '#loginContainer canvas';

//document.querySelector("[data-e2e=\"profile-icon\"]");

async function login(page) {
    await page.goto('https://www.tiktok.com/login/qrcode');
    await page.waitForSelector(QR_CODE_CANVAS_SELECTOR);

    const dataUrl = await page.$eval(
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
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');

    ti.buffer(Buffer.from(base64, 'base64'), { width: 64, height: 64, preserveAspectRatio: true });
}

async function bootstrap() {
    puppeteer.use(PluginStealth());

    console.info('[streak] starting browser...');

    const browser = await puppeteer.launch({
        headless: false,
        userDataDir: path.resolve('.cache', 'puppeteer'),
        width: 720,
        height: 680
    });
    const page = await browser.newPage();

    //await page.goto('https://www.tiktok.com/');
    await login(page);


    //await browser.close();
}

void bootstrap()
    .catch((err) => {
        console.error('Something went wrong...');
        console.error(err instanceof Error ? err.stack : String(err));
    });
