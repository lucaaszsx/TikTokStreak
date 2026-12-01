import {
    TIKTOK_PAGE_MESSAGES_TAB,
    TIKTOK_ACCOUNT_INFO,
    TIKTOK_BASE_PAGE,

    CHAT_MESSAGE_INPUT_SELECTOR,
    CHAT_MESSAGE_SEND_SELECTOR
} from './constants.js';

export async function getUserInfo(browser, page) {
    const cookies = (await browser.cookies())
        .filter((c) => c.domain.endsWith('tiktok.com'));
    if (cookies.findIndex((c) => c.name === 'sessionid' && c.value) < 0) return null;
    if (!new URL(page.url()).hostname.endsWith('tiktok.com'))
        await page.goto(TIKTOK_BASE_PAGE, { waitUntil: 'domcontentloaded' });

    try {
        const data = await page.evaluate(async (url) => {
            const res = await fetch(url, { credentials: 'include' });
            return res.json();
        }, TIKTOK_ACCOUNT_INFO);
        if (data.message !== 'success') return null;

        return data.data;
    } catch (err) {
        return false;
    }
}

export async function openConversation(page, uid) {
    await page.goto(`${TIKTOK_PAGE_MESSAGES_TAB}?u=${uid}`);
}

export async function sendMessage(page, uid, text) {
    await openConversation(uid);

    await page.waitForSelector(CHAT_MESSAGE_INPUT_SELECTOR);
    await page.type(CHAT_MESSAGE_INPUT_SELECTOR, text, { delay: 50 });

    await page.waitForSelector(CHAT_MESSAGE_SEND_SELECTOR);
    await page.click(CHAT_MESSAGE_SEND_SELECTOR);
}
