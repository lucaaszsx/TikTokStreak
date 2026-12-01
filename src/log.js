const ANSI_RED = '\x1b[031m';
const ANSI_GREEN = '\x1b[032m';
const ANSI_YELLOW = '\x1b[033m';
const ANSI_BLUE = '\x1b[034m';
const ANSI_NC = '\x1b[0m';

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