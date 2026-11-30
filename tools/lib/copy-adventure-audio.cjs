const fs = require('node:fs');
const path = require('node:path');

/** Keep isolated preview projects small while preserving the existing resource UUIDs. */
module.exports = function copyAdventureAudio(root, project) {
    for (const directory of ['assets/resources', 'assets/resources/audio', 'assets/resources/audio/music']) {
        fs.mkdirSync(path.join(project, directory), { recursive: true });
        fs.copyFileSync(path.join(root, directory + '.meta'), path.join(project, directory + '.meta'));
    }
    for (const suffix of ['', '.meta']) {
        const relative = 'assets/resources/audio/music/bgm.mp3' + suffix;
        fs.copyFileSync(path.join(root, relative), path.join(project, relative));
    }
};
