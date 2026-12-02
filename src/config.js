import { existsSync, readFileSync } from 'node:fs';
import { Log } from './log.js';
import { load } from 'js-yaml';
import path from 'node:path';
import cron from 'node-cron';
import z from 'zod';

const CONFIG_PATH = path.resolve('config.yaml');
const CONFIG_SCHEMA = z.object({
    browser: z.object({
        headless: z.boolean().or(z.literal('new')),
        width: z.int(),
        height: z.int(),
        userDataDir: z.string()
    }),

    streak: z.object({
        sendAt: z.string().refine(
            (value) => cron.validate(value),
            { error: '"sendAt" must be a valid cron schedule time format' }
        ),
        timeZone: z.string(),
        delayBetweenFriends: z.int(),
        friends: z.array(z.string().regex(/^\d+$/))
    })
});

export function loadConfig() {
    if (!existsSync(CONFIG_PATH)) {
        Log.error('Missing configuration file:', CONFIG_PATH);
        process.exit(1);
    }

    try {
        const parsedConfig = CONFIG_SCHEMA.safeParse(load(readFileSync(CONFIG_PATH, 'utf-8')));

        if (!parsedConfig.success) {
            Log.error('Invalid configuration file:');
            for (const issue of parsedConfig.error.issues)
                Log.error(`${issue.path.join('.')}: ${issue.message}`);
            process.exit(1);
        }

        return parsedConfig.data;
    } catch (err) {
        Log.error('Failed to parse configuration file');
        Log.error(err instanceof Error ? err.message : String(err));
        process.exit(1);
    }
}