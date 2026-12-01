import { ANSI_BLUE, ANSI_GREEN, ANSI_NC, ANSI_RED, ANSI_YELLOW } from "./constants.js";

const print = (type, color, ...args) => {
    if (typeof args[0] === 'string')
        args[0] = color + args[0] + ANSI_NC;
    if (type in console) console[type](...args);
    else throw new Error(`Method "${type}" doesn't exists on console object`);
}

export const Log = {
    info(...args) {
        print('info', ANSI_BLUE, ...args);
    },

    success(...args) {
        print('info', ANSI_GREEN, ...args);
    },

    warn(...args) {
        print('info', ANSI_YELLOW, ...args);
    },

    error(...args) {
        print('error', ANSI_RED, ...args);
    },
}
