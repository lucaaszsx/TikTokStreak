import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { load } from 'js-yaml';
import path from 'node:path';
import cron from 'node-cron';
import z from 'zod';
import { dump } from 'js-yaml';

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
        message: z.string(),
        timeZone: z.string(),
        delayBetweenFriends: z.int(),
        friends: z.array(z.string().regex(/^\d+$/))
    })
});

export function loadConfig() {
    if (!existsSync(CONFIG_PATH))
        throw new Error('Missing configuration file: ' + CONFIG_PATH);

    const parsedConfig = CONFIG_SCHEMA.safeParse(load(readFileSync(CONFIG_PATH, 'utf-8')));

    if (!parsedConfig.success) {
        throw new Error(
            'Invalid configuration file:\n' +
            mapZodIssues(parsedConfig.error.issues)
        );
    }

    return parsedConfig.data;
}

export function saveConfig(config) {
    const parsedConfig = CONFIG_SCHEMA.safeParse(config);

    if (!parsedConfig.success) {
        throw new Error(
            'Invalid configuration:\n' +
            mapZodIssues(parsedConfig.error.issues)
        );
    }

    const yamlContent = dump(parsedConfig.data);
    writeFileSync(CONFIG_PATH, yamlContent);
}

function mapZodIssues(issues) {
    return issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('\n')
}