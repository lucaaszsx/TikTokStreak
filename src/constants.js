export const ANSI_RED = '\x1b[031m';
export const ANSI_GREEN = '\x1b[032m';
export const ANSI_YELLOW = '\x1b[033m';
export const ANSI_BLUE = '\x1b[034m';
export const ANSI_NC = '\x1b[0m';

export const TIKTOK_BASE_PAGE = 'https://www.tiktok.com';
export const TIKTOK_PAGE_LOGIN_QR = `${TIKTOK_BASE_PAGE}/login/qrcode`;
export const TIKTOK_PAGE_MESSAGES_TAB = `${TIKTOK_BASE_PAGE}/messages`;
export const TIKTOK_ACCOUNT_INFO = `${TIKTOK_BASE_PAGE}/passport/web/account/info/?aid=1459`;

export const QR_CODE_CANVAS_SELECTOR = '#loginContainer canvas';
export const CHAT_MESSAGE_INPUT_SELECTOR = '[contenteditable=true]';
export const CHAT_MESSAGE_SEND_SELECTOR = '[aria-label="Send"]';
export const DM_LIST_SELECTOR = '[data-e2e="dm-new-conversation-list"]';
export const DM_ITEM_SELECTOR = '[data-e2e="dm-new-conversation-item"]';
export const DM_ITEM_NICKNAME_SELECTOR = '[data-e2e="dm-new-conversation-nickname"]';
export const VERIFICATION_MODAL_SELECTOR = '#idv-modal-container';
export const VERIFICATION_MODAL_ITEMS_SELECTOR = '[class*="pc-home-items-"]';
export const VERIFICATION_MODAL_ITEM_DESC_SELECTOR = '[class*="pc-home-item-desc"]';
export const VERIFICATION_MODAL_ITEM_DETAIL_SELECTOR = '[class*="pc-home-item-sub-desc"]';
export const VERIFICATION_MODAL_INPUT_CODE_SELECTOR = 'input[placeholder="Enter 6-digit code"]';
export const VERIFICATION_MODAL_NEXT_BUTTON_SELECTOR = '[data-testid="tux-web-button-container"] button[data-testid="tux-web-button"]';
export const VERIFICATION_MODAL_ERROR_SELECTOR = '[class*="pc-email-otp-input"] [class*="tux-form-item-footer--error"]';