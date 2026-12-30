// Cria o arquivo .env com os segredos que faltarem (para o seu computador).
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
let t = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
const por = (k, v) => { if (!new RegExp(`^${k}=`, 'm').test(t)) t = (t.trimEnd() + `\n${k}=${v}\n`).trimStart() }
por('ADMIN_HOST', 'admin.localhost')
por('SEGREDO', randomBytes(32).toString('hex'))
por('SETUP_TOKEN', randomBytes(8).toString('hex'))
por('EXEMPLOS', 'sim')
writeFileSync('.env', t)
console.log('\nPainel: http://admin.localhost:8787')
console.log('Código de configuração (usado uma única vez):', t.match(/^SETUP_TOKEN=(.*)$/m)[1].trim(), '\n')
