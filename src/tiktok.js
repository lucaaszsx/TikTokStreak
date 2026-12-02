import {
    TIKTOK_PAGE_MESSAGES_TAB,
    TIKTOK_ACCOUNT_INFO,
    TIKTOK_BASE_PAGE,

    CHAT_MESSAGE_INPUT_SELECTOR,
    CHAT_MESSAGE_SEND_SELECTOR,
    VERIFICATION_MODAL_SELECTOR,
    VERIFICATION_MODAL_ITEMS_SELECTOR,
    VERIFICATION_MODAL_ITEM_DESC_SELECTOR,
    VERIFICATION_MODAL_ITEM_DETAIL_SELECTOR,
    VERIFICATION_MODAL_INPUT_CODE_SELECTOR,
    VERIFICATION_MODAL_NEXT_BUTTON_SELECTOR,
    VERIFICATION_MODAL_ERROR_SELECTOR,
    DM_LIST_SELECTOR,
    DM_ITEM_SELECTOR,
    DM_ITEM_NICKNAME_SELECTOR
} from './constants.js';

export const USER_ID_REGEX = /^\d{15,20}$/;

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

export async function isVerificationModalOpen(page) {
    return (await page.$(VERIFICATION_MODAL_SELECTOR)) !== null;
}

export async function waitVerificationModal(page) {
    await page.waitForSelector(VERIFICATION_MODAL_SELECTOR, { timeout: 5_000 });
}

export async function waitVerificationModalItems(page) {
    await page.waitForSelector(VERIFICATION_MODAL_ITEMS_SELECTOR, { timeout: 25_000 });
}

export async function getVerificationOptions(page) {
    try {
        await waitVerificationModal(page);
        await waitVerificationModalItems(page);
    } catch {
        return [];
    }

    return page.evaluate(
        (modalSelector, descSelector, detailSelector) => {
            const container = document.querySelector(modalSelector);
            if (!container) return [];

            return Array.from(container.children).map((item, index) => ({
                method: item.querySelector(descSelector)?.textContent.trim().toUpperCase() || 'UNIDENTIFIABLE',
                detail: item.querySelector(detailSelector)?.textContent.trim() || 'no detail',
                index
            }));
        },
        VERIFICATION_MODAL_ITEMS_SELECTOR,
        VERIFICATION_MODAL_ITEM_DESC_SELECTOR,
        VERIFICATION_MODAL_ITEM_DETAIL_SELECTOR
    );
}

export async function selectVerificationOption(page, method) {
    try {
        await waitVerificationModal(page);
        await waitVerificationModalItems(page);
    } catch {
        return { ok: false, error: 'Verification modal not found' };
    }

    const handle = await page.evaluateHandle(
        (modalSelector, descSelector, method) => {
            const container = document.querySelector(modalSelector);
            if (!container) return null;

            return Array.from(container.children).find((item) =>
                item.querySelector(descSelector)?.textContent.trim().toUpperCase() === method.trim().toUpperCase());
        },
        VERIFICATION_MODAL_ITEMS_SELECTOR,
        VERIFICATION_MODAL_ITEM_DESC_SELECTOR,
        method
    );
    const element = handle.asElement();
    if (!element) return { ok: false, error: 'Verification option element not found' };

    await element.scrollIntoView();
    await element.click();

    await page.waitForSelector(VERIFICATION_MODAL_NEXT_BUTTON_SELECTOR, { timeout: 10_000 });

    return { ok: true };
}

export async function enterVerificationCode(page, code) {
    try {
        await waitVerificationModal(page);
    } catch {
        return { ok: false, error: 'Verification modal not found' };
    }

    await page.waitForSelector(VERIFICATION_MODAL_INPUT_CODE_SELECTOR, { timeout: 10_000 });
    await page.type(VERIFICATION_MODAL_INPUT_CODE_SELECTOR, code, { delay: 50 });

    const nextButton = await page.waitForSelector(VERIFICATION_MODAL_NEXT_BUTTON_SELECTOR, { timeout: 5_000 });

    if (!nextButton) return { ok: false, error: 'Next button not found' };
    else if (await nextButton.evaluate((el) => el.disabled)) return { ok: false, error: 'Next button found, but it is disabled, probably verification code has expired' };

    await nextButton.click();

    try {
        return await Promise.race([
            page.waitForFunction(() => location.pathname.startsWith('/foryou'), { timeout: 10_000 })
                .then(() => ({ ok: true })),
            page.waitForSelector(VERIFICATION_MODAL_ERROR_SELECTOR, { timeout: 10_000 })
                .then(async (el) => ({
                    ok: false,
                    error: await el.evaluate((e) => e.textContent.trim())
                }))
        ]);
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : String(err)
        };
    }
}

export async function getDMChannelsList(page) {
    if (!page.url().startsWith(TIKTOK_PAGE_MESSAGES_TAB))
        await page.goto(TIKTOK_PAGE_MESSAGES_TAB, { waitUntil: 'domcontentloaded' });

    const itemSelector = `${DM_LIST_SELECTOR} ${DM_ITEM_SELECTOR}`;
    await page.waitForSelector(itemSelector);

    const items = await page.$$eval(
        itemSelector,
        (elements, nicknameSelector) => elements.map((el) => ({
            nickname: el.querySelector(nicknameSelector)?.textContent?.trim() ?? 'unindentifiable',
            id: el.getAttribute('data-conv-id').split(':').at(2) ?? null
        })),
        DM_ITEM_NICKNAME_SELECTOR
    );

    return items.filter((item) => isValidTikTokId(item.id));
}

export async function openConversation(page, uid) {
    await page.goto(`${TIKTOK_PAGE_MESSAGES_TAB}?u=${uid}`);
}

export async function sendMessage(page, uid, text) {
    await openConversation(page, uid);

    await page.waitForSelector(CHAT_MESSAGE_INPUT_SELECTOR);
    await page.type(CHAT_MESSAGE_INPUT_SELECTOR, text, { delay: 50 });

    await page.waitForSelector(CHAT_MESSAGE_SEND_SELECTOR);
    await page.click(CHAT_MESSAGE_SEND_SELECTOR);
}

export function isValidTikTokId(id) {
    return USER_ID_REGEX.test(id);
}
