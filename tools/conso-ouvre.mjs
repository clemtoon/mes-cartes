#!/usr/bin/env node
// Hook SessionStart : sur l'ordinateur du propriétaire, lance le serveur « direct » de conso (conso-serve.mjs) s'il ne tourne
// pas déjà, et ouvre la page dans le navigateur. Une seule fois : si le port répond, un onglet est déjà là, on ne rouvre rien.
// Ignoré dans une session cloud (CLAUDE_CODE_REMOTE) : le conteneur n'a ni écran ni navigateur du propriétaire, et le
// téléphone ne peut pas le joindre ; le suivi cloud passe par conso-sync.mjs et la branche `conso`.
// Ne doit JAMAIS gêner le démarrage : tout est détaché, erreurs avalées, code de sortie 0.
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PORT = 8787;
const ici = path.dirname(fileURLToPath(import.meta.url));
const fin = () => process.exit(0);
if (process.env.CLAUDE_CODE_REMOTE) fin();

const lance = (cmd, args) => { try { spawn(cmd, args, { detached: true, stdio: 'ignore', shell: false }).on('error', () => {}).unref(); } catch {} };
const s = net.connect(PORT, '127.0.0.1');
s.on('connect', () => { s.destroy(); fin(); }); // déjà en marche
s.on('error', () => {
  lance(process.execPath, [path.join(ici, 'conso-serve.mjs'), '--port', String(PORT)]);
  setTimeout(() => {
    const url = 'http://localhost:' + PORT;
    if (process.platform === 'darwin') lance('open', [url]);
    else if (process.platform === 'win32') lance('cmd', ['/c', 'start', '', url]);
    else lance('xdg-open', [url]);
    setTimeout(fin, 300);
  }, 800); // laisse au serveur le temps d'écouter
});
setTimeout(fin, 3000);
