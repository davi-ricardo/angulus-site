// SQLite embutido no Node, com a mesma forma de uso que o restante do código já tinha.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export function abrirBanco(pasta, { exemplos = false } = {}) {
  mkdirSync(pasta, { recursive: true })
  const db = new DatabaseSync(join(pasta, 'angulus.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
  const transacao = (fn) => {
    db.exec('BEGIN')
    try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
  }

  // Migrações: cada arquivo roda uma única vez.
  db.exec('CREATE TABLE IF NOT EXISTS _migracoes (nome TEXT PRIMARY KEY)')
  const feitas = new Set(db.prepare('SELECT nome FROM _migracoes').all().map((l) => l.nome))
  const novo = feitas.size === 0
  const dir = new URL('../migrations/', import.meta.url)
  for (const nome of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
    if (feitas.has(nome)) continue
    transacao(() => {
      db.exec(readFileSync(new URL(nome, dir), 'utf8'))
      db.prepare('INSERT INTO _migracoes (nome) VALUES (?)').run(nome)
    })
  }
  // Em um banco novo de produção, não entra artigo nem produto de exemplo.
  if (novo && !exemplos) db.exec('DELETE FROM artigos; DELETE FROM produtos;')

  const preparar = (sql, valores = []) => ({
    bind: (...v) => preparar(sql, v),
    executar: () => db.prepare(sql).run(...valores),
    all: async () => ({ results: db.prepare(sql).all(...valores) }),
    first: async () => db.prepare(sql).get(...valores) ?? null,
    run: async () => ({ meta: { last_row_id: Number(db.prepare(sql).run(...valores).lastInsertRowid) } }),
  })
  return {
    prepare: (sql) => preparar(sql),
    batch: async (lista) => transacao(() => lista.map((c) => c.executar())),
  }
}
