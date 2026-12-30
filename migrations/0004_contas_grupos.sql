-- Contas, permissões, grupos de afiliados e aparência.
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  senha TEXT NOT NULL, papel TEXT NOT NULL DEFAULT 'equipe' CHECK (papel IN ('dono','equipe')),
  permissoes TEXT NOT NULL DEFAULT '', ativo INTEGER NOT NULL DEFAULT 1,
  trocar_senha INTEGER NOT NULL DEFAULT 0, totp TEXT, totp_ativo INTEGER NOT NULL DEFAULT 0,
  totp_passo INTEGER NOT NULL DEFAULT 0, codigos TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX um_dono ON usuarios(papel) WHERE papel='dono';
CREATE TABLE sessoes (
  id TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira INTEGER NOT NULL, visto INTEGER NOT NULL
);
CREATE TABLE tentativas (chave TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX tentativas_chave ON tentativas(chave, quando);
CREATE TABLE auditoria (
  id INTEGER PRIMARY KEY, quando TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  quem TEXT NOT NULL, acao TEXT NOT NULL, detalhe TEXT NOT NULL DEFAULT ''
);
CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);

CREATE TABLE grupos (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, descricao TEXT NOT NULL,
  cor TEXT NOT NULL DEFAULT '', ordem INTEGER NOT NULL DEFAULT 10,
  publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0,1))
);
INSERT INTO grupos (nome,slug,descricao,ordem,publicado) VALUES
('Setup','setup','Mousepads, light bars, soundbars e braços articulados.',1,1),
('Hardware','hardware','Memórias RAM, SSDs e outras peças.',2,1),
('Gadgets','gadgets','Robozinhos de mesa e outras curiosidades úteis.',3,1);

CREATE TABLE produtos_novo (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, nome TEXT NOT NULL,
  grupo_id INTEGER NOT NULL REFERENCES grupos(id), tipo TEXT NOT NULL,
  imagem TEXT NOT NULL DEFAULT '', para_quem TEXT NOT NULL, nao_para_quem TEXT NOT NULL,
  pontos_fortes TEXT NOT NULL, pontos_fracos TEXT NOT NULL,
  testado INTEGER NOT NULL DEFAULT 0 CHECK (testado IN (0,1)),
  loja TEXT NOT NULL, link_afiliado TEXT NOT NULL, cliques INTEGER NOT NULL DEFAULT 0,
  publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0,1))
);
-- Os produtos que já existem vão para um dos três grupos; o nome antigo vira o "tipo".
INSERT INTO produtos_novo (id,slug,nome,grupo_id,tipo,para_quem,nao_para_quem,pontos_fortes,pontos_fracos,testado,loja,link_afiliado,publicado)
SELECT id,slug,nome,(SELECT id FROM grupos WHERE slug='setup'),colecao,para_quem,nao_para_quem,pontos_fortes,pontos_fracos,testado,loja,link_afiliado,publicado FROM produtos;
DROP TABLE produtos;
ALTER TABLE produtos_novo RENAME TO produtos;

ALTER TABLE artigos ADD COLUMN autor_id INTEGER;
ALTER TABLE artigos ADD COLUMN imagem TEXT NOT NULL DEFAULT '';
ALTER TABLE artigos ADD COLUMN estilo TEXT NOT NULL DEFAULT 'normal' CHECK (estilo IN ('normal','azul','escuro'));
UPDATE artigos SET estilo='azul' WHERE slug='pc-lento-nem-sempre-e-pc-velho';
