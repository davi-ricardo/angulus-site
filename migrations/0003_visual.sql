ALTER TABLE artigos ADD COLUMN destaque INTEGER NOT NULL DEFAULT 0 CHECK (destaque IN (0,1));
-- Conteúdo de EXEMPLO, igual ao do desenho.
UPDATE artigos SET destaque=1, resumo='Nem para todos, nem só para programadores. Veja em que situações ele faz sentido e quando é melhor ficar onde está.'
  WHERE slug='quando-o-linux-vale-a-pena' AND resumo='Em que situações ele faz sentido e quando é melhor ficar onde está.';
UPDATE artigos SET criado_em='2000-01-03' WHERE slug='como-revisar-sem-reler-tudo';
UPDATE artigos SET criado_em='2000-01-02' WHERE slug='pc-lento-nem-sempre-e-pc-velho';
INSERT OR IGNORE INTO artigos (slug,titulo,serie,resumo,corpo,publicado,criado_em) VALUES
('o-que-a-ia-muda-no-jeito-de-estudar','O que a IA muda no jeito de estudar?','Cultura digital','Ganhos, riscos e bom senso.','Texto de exemplo.',1,'2000-01-01');
INSERT OR IGNORE INTO produtos (slug,nome,colecao,para_quem,nao_para_quem,pontos_fortes,pontos_fracos,testado,loja,link_afiliado,publicado) VALUES
('exemplo-luminaria','Luminária de exemplo','Mesa de estudo','Quem estuda à noite.','Exemplo.','Exemplo.','Exemplo.',0,'Loja de exemplo','https://example.com/luminaria',1),
('exemplo-suporte','Suporte de exemplo','Trabalho em casa','Quem usa notebook o dia todo.','Exemplo.','Exemplo.','Exemplo.',0,'Loja de exemplo','https://example.com/suporte',1);
