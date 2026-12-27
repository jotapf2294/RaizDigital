# Checklist manual offline · Raiz Digital

## Preparação

- [ ] `npm run verify:offline` passa (typecheck + build de produção + testes).
- [ ] Servir `dist/` por HTTPS ou `localhost` (`npm run preview`).
- [ ] Abrir a app uma vez com rede e esperar pelo aviso “App pronta para uso offline”.
- [ ] Confirmar que o manifest e os ícones aparecem nas ferramentas do navegador.

## Browser desktop

- [ ] Ativar o modo avião ou desligar a rede.
- [ ] Recarregar a página: o App Shell abre a partir do Service Worker.
- [ ] Navegar por Início, Hortas, Wiki e Caderno.
- [ ] Criar/editar uma horta, um canteiro e uma planta.
- [ ] Registar uma rega e concluir um card no Início.
- [ ] Pesquisar na Wiki e no Caderno.
- [ ] Abrir a pesquisa global (`Ctrl/Cmd+K`).
- [ ] Exportar backup ZIP: o download contém `backup.json` e `media/`.
- [ ] Confirmar que o contador da outbox aumentou.
- [ ] Importar o ZIP exportado: a pré-visualização valida checksums e contagens.
- [ ] Testar Merge seguro: registos locais mais recentes não são substituídos.
- [ ] Testar Substituir tudo: os dados ficam iguais ao ZIP.
- [ ] Confirmar que `backups_log` tem uma entrada `gerado` e outra `restaurado`.
- [ ] Repetir a criação/edição depois do restauro.

## Android Chrome

- [ ] Instalar a PWA no ecrã inicial.
- [ ] Abrir uma vez com rede.
- [ ] Ativar o modo avião.
- [ ] Abrir a app pelo ícone instalado.
- [ ] Navegar pelos quatro canais e fazer scroll.
- [ ] Criar dados e confirmar que persistem depois de fechar/reabrir.
- [ ] Exportar ZIP.
- [ ] Usar “Partilhar ZIP” se o Web Share API estiver disponível; caso contrário confirmar o download.
- [ ] Importar o ZIP em modo Merge e em modo Substituir.
- [ ] Confirmar mensagens de erro claras quando o ficheiro é corrompido.
- [ ] Desligar o modo avião e confirmar que não é necessário qualquer pedido de rede para usar os dados.

## Falhas e casos-limite

- [ ] Selecionar um ZIP com `backup.json` alterado: deve falhar na assinatura.
- [ ] Alterar um ficheiro em `media/`: deve falhar no checksum.
- [ ] Importar um backup antigo JSON: deve ser reconhecido como formato legado.
- [ ] Forçar um conflito (dois registos com o mesmo UUID e `updatedAt`, conteúdo diferente): o modo Merge deve manter o local e reportar o conflito.
- [ ] Preencher armazenamento até perto da quota: o erro deve indicar uso/quota.
- [ ] Negar persistência: a app continua a funcionar e mostra estado “Local”.
- [ ] Conceder persistência: o estado passa a “Persistente”.

## Critérios de aceitação

- [ ] Nenhuma operação essencial exige rede.
- [ ] Nenhum import parcial altera a base de dados.
- [ ] O ZIP exportado pode ser restaurado noutra instalação.
- [ ] Os Blobs de imagens/PDFs sobrevivem ao ciclo exportar → importar.
- [ ] A outbox mantém eventos coerentes depois de criar, apagar e restaurar.
