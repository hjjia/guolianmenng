/** Inject a disposable test backend before LaunchScreen can start its background login. */
async function useLaunchConfiguration(page, configuration) {
    // The launch configuration is imported by the startup bundles. Leave map
    // and board downloads on the normal browser path, including during teardown.
    await page.route('**/{main,launch-ui}/import/**/*.json', async route => {
        const response = await route.fetch(), body = await response.text();
        if (!body.includes('developmentAccount') && !body.includes('gameEnvironment')) return route.fulfill({ response });
        let value; try { value = JSON.parse(body); } catch { return route.fulfill({ response }); }
        function visit(node) {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node.platformNotice)) Object.assign(node, configuration);
            if (node.gameEnvironment?.configuration) Object.assign(node.gameEnvironment.configuration, configuration);
            for (const child of Object.values(node)) if (child && typeof child === 'object') visit(child);
        }
        visit(value); await route.fulfill({ response, body: JSON.stringify(value) });
    });
}
module.exports = { useLaunchConfiguration };
