exports.configs = {
    '*': {
        hooks: './hooks.js',
        options: {
            mode: {
                label: '后台环境',
                description: 'auto：Web 调试使用 development，发布或小游戏使用 production；也可填写 test 等 .env 环境名。',
                default: 'auto',
                render: { ui: 'ui-input' },
            },
        },
    },
};
