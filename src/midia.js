// Envio de imagens. O tipo é decidido pelo conteúdo do arquivo, nunca pelo nome.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'

export const MAXIMO = 3 * 1024 * 1024
export const CAMINHO = /^\/imagens\/[a-f0-9]{32}\.(jpg|png|webp)$/

function formato(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  return null
}
export async function lerImagem(arquivo) {
  if (arquivo.size > MAXIMO) return { erro: 'A imagem precisa ter até 3 MB.' }
  const dados = Buffer.from(await arquivo.arrayBuffer()), tipo = formato(dados)
  return tipo ? { dados, tipo } : { erro: 'Envie uma imagem JPG, PNG ou WEBP.' }
}
export function guardarImagem(env, { dados, tipo }) {
  const pasta = join(env.DADOS || 'dados', 'imagens'), nome = `${randomBytes(16).toString('hex')}.${tipo}`
  mkdirSync(pasta, { recursive: true })
  writeFileSync(join(pasta, nome), dados)
  return `/imagens/${nome}`
}
