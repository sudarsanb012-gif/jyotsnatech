const fs = require('fs');
const path = require('path');

const appRoot = __dirname;
const repoUploadsDir = path.join(appRoot, 'public', 'uploads');
const repoResumesDir = path.join(repoUploadsDir, 'resumes');
const repoSettingsPath = path.join(appRoot, 'settings.json');
const repoDbPath = path.join(appRoot, 'database.sqlite');

function resolvePersistentContext() {
    if (process.env.DATA_DIR && String(process.env.DATA_DIR).trim()) {
        return {
            isExternal: true,
            baseDir: path.resolve(String(process.env.DATA_DIR).trim()),
            versionsRoot: null,
            currentVersionName: null
        };
    }

    // Detect Hostinger versioned deployment layout: .../hbuilds/versions/<uuid>/nodejs
    const normalizedRoot = path.resolve(appRoot);
    const match = normalizedRoot.match(/^(.*)[\\/]+hbuilds[\\/]+versions[\\/]+([^\\/]+)(?:[\\/]+.*)?$/i);
    if (match && match[1]) {
        return {
            isExternal: true,
            baseDir: path.join(match[1], 'persistent_data'),
            versionsRoot: path.join(match[1], 'hbuilds', 'versions'),
            currentVersionName: match[2]
        };
    }

    return {
        isExternal: false,
        baseDir: null,
        versionsRoot: null,
        currentVersionName: null
    };
}

function copyFileIfMissing(src, dest) {
    try {
        if (!fs.existsSync(src) || fs.existsSync(dest)) return false;
        const stat = fs.statSync(src);
        if (!stat.isFile()) return false;
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
        return true;
    } catch (_) {
        return false;
    }
}

function copyDirNonDestructive(srcDir, destDir) {
    try {
        if (!fs.existsSync(srcDir)) return;
        const entries = fs.readdirSync(srcDir, { withFileTypes: true });
        fs.mkdirSync(destDir, { recursive: true });
        for (const entry of entries) {
            if (!entry || entry.name === '.gitkeep') continue;
            const srcPath = path.join(srcDir, entry.name);
            const destPath = path.join(destDir, entry.name);
            if (entry.isDirectory()) {
                copyDirNonDestructive(srcPath, destPath);
            } else if (entry.isFile()) {
                copyFileIfMissing(srcPath, destPath);
            }
        }
    } catch (_) {}
}

function getPreviousVersionDirs(versionsRoot, currentVersionName) {
    const dirs = [];
    if (!versionsRoot || !fs.existsSync(versionsRoot)) return dirs;
    try {
        const entries = fs.readdirSync(versionsRoot, { withFileTypes: true })
            .filter(d => d.isDirectory() && d.name !== currentVersionName)
            .map(d => {
                const full = path.join(versionsRoot, d.name);
                let mtimeMs = 0;
                try { mtimeMs = fs.statSync(full).mtimeMs || 0; } catch (_) {}
                return { full, mtimeMs };
            })
            .sort((a, b) => b.mtimeMs - a.mtimeMs);

        for (const item of entries) {
            const nodejsDir = path.join(item.full, 'nodejs');
            if (fs.existsSync(nodejsDir)) dirs.push(nodejsDir);
            dirs.push(item.full);
        }
    } catch (_) {}
    return dirs;
}

function buildStoragePaths() {
    const ctx = resolvePersistentContext();

    if (!ctx.isExternal || !ctx.baseDir) {
        fs.mkdirSync(repoResumesDir, { recursive: true });
        return {
            isExternal: false,
            baseDir: appRoot,
            dbPath: repoDbPath,
            uploadsDir: repoUploadsDir,
            resumesDir: repoResumesDir,
            settingsPath: repoSettingsPath,
            repoSettingsPath,
            repoUploadsDir
        };
    }

    const baseDir = ctx.baseDir;
    const dbPath = path.join(baseDir, 'database.sqlite');
    const uploadsDir = path.join(baseDir, 'uploads');
    const resumesDir = path.join(uploadsDir, 'resumes');
    const settingsPath = path.join(baseDir, 'settings.json');

    try {
        fs.mkdirSync(resumesDir, { recursive: true });
    } catch (err) {
        console.warn('Persistent data directory fallback:', err.message);
        fs.mkdirSync(repoResumesDir, { recursive: true });
        return {
            isExternal: false,
            baseDir: appRoot,
            dbPath: repoDbPath,
            uploadsDir: repoUploadsDir,
            resumesDir: repoResumesDir,
            settingsPath: repoSettingsPath,
            repoSettingsPath,
            repoUploadsDir
        };
    }

    // Migrate existing data/documents non-destructively from previous deployments or current repo
    const candidateDirs = [
        ...getPreviousVersionDirs(ctx.versionsRoot, ctx.currentVersionName),
        appRoot
    ];

    if (!fs.existsSync(dbPath)) {
        for (const dir of candidateDirs) {
            const candidateDb = path.join(dir, 'database.sqlite');
            try {
                if (fs.existsSync(candidateDb) && fs.statSync(candidateDb).size > 0) {
                    copyFileIfMissing(candidateDb, dbPath);
                    copyFileIfMissing(path.join(dir, 'database.sqlite-wal'), dbPath + '-wal');
                    copyFileIfMissing(path.join(dir, 'database.sqlite-shm'), dbPath + '-shm');
                    break;
                }
            } catch (_) {}
        }
    }

    if (!fs.existsSync(settingsPath)) {
        for (const dir of candidateDirs) {
            const candidateSettings = path.join(dir, 'settings.json');
            try {
                if (fs.existsSync(candidateSettings) && fs.statSync(candidateSettings).size > 0) {
                    copyFileIfMissing(candidateSettings, settingsPath);
                    break;
                }
            } catch (_) {}
        }
    }

    for (const dir of candidateDirs) {
        copyDirNonDestructive(path.join(dir, 'public', 'uploads'), uploadsDir);
    }

    return {
        isExternal: true,
        baseDir,
        dbPath,
        uploadsDir,
        resumesDir,
        settingsPath,
        repoSettingsPath,
        repoUploadsDir
    };
}

module.exports = buildStoragePaths();
