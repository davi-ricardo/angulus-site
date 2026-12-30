// Cópia consistente do banco, mesmo com o site ligado.
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
const pasta = process.env.DADOS || 'dados'
const destino = join(pasta, `copia-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`)
new DatabaseSync(join(pasta, 'angulus.sqlite')).exec(`VACUUM INTO '${destino.replaceAll("'", "''")}'`)
console.log('Cópia criada:', destino)
