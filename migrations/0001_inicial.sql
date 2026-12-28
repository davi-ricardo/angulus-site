CREATE TABLE artigos (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, titulo TEXT NOT NULL,
  serie TEXT NOT NULL, resumo TEXT NOT NULL, corpo TEXT NOT NULL,
  publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0,1)),
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE ferramentas (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, descricao TEXT NOT NULL,
  uso TEXT NOT NULL CHECK (uso IN ('estudar','trabalhar','criar')),
  url TEXT NOT NULL, publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0,1))
);
CREATE TABLE produtos (
  id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, colecao TEXT NOT NULL,
  para_quem TEXT NOT NULL, nao_para_quem TEXT NOT NULL, pontos_fortes TEXT NOT NULL, pontos_fracos TEXT NOT NULL,
  testado INTEGER NOT NULL DEFAULT 0 CHECK (testado IN (0,1)),
  loja TEXT NOT NULL, link_afiliado TEXT NOT NULL,
  publicado INTEGER NOT NULL DEFAULT 0 CHECK (publicado IN (0,1))
);
