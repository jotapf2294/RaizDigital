# 🌿 RaizDigital v1

**RaizDigital** é uma Progressive Web App (PWA)

A primeira instalação/abertura deve ser feita online para a aplicação guardar o shell e os recursos locais na cache do navegador. Depois de o Service Worker concluir a instalação, hortas, tarefas, Wiki, diário, colheitas, custos, backups e restantes dados locais continuam disponíveis sem rede ou em modo de voo. A previsão do Open-Meteo é a única funcionalidade que precisa de internet; quando offline, a última previsão guardada continua disponível.

![License](https://img.shields.io/badge/license-MIT-green)
![PWA](https://img.shields.io/badge/PWA-Ready-orange)
![Version](https://img.shields.io/badge/version-2.0.0-blue)

## 🚀 Funcionalidades Principais

### 🌱 Gestão da Horta 

### 📖 Wiki & Livro de Notas

### ⚙️ Configurações & Dados

Os dados são mantidos localmente no navegador. A área **Backup** permite exportar JSON completo, opcionalmente protegido com AES-GCM e palavra-passe, e importar backups existentes. Backups JSON não encriptados da versão anterior continuam compatíveis.

Itens apagados vão para a **Lixeira**, onde podem ser restaurados durante 30 dias. A limpeza de itens expirados ocorre quando a aplicação inicia. O lembrete semanal de backup aparece na aplicação; notificações do navegador são opcionais e dependem de permissão e da aplicação estar aberta ou ativa.

O **Diário de pragas e doenças** guarda observações e fotografias localmente e inclui as imagens nos backups. Em **Tarefas**, podes pedir uma previsão local do Open-Meteo para cinco dias; a localização só é solicitada quando ativada, e as sugestões de rega exigem confirmação antes de alterar o planeamento.

**Colheitas** regista quantidades por planta e unidade, com totais separados para não somar medidas incompatíveis. **Inventário** acompanha sementes e materiais, limites de stock e validades. O **Diário da horta** reúne tarefas, colheitas, observações de pragas, intervenções e alterações ao solo numa cronologia; inclui filtros e permite registar pH, materiais e notas do solo. Estes dados também são incluídos nos backups e os registos apagados podem ser recuperados pela Lixeira.

Em **Hortas**, cada cultivo pode registar sementeira, germinação, transplante e previsão de colheita; a aplicação avisa quando a mesma família botânica está ativa ou foi cultivada nos últimos três anos no mesmo canteiro. **Diário de água** separa litros de rega e milímetros de chuva, com totais dos últimos 30 dias. Em **Rendimento**, podes registar despesas e atribuir um valor por unidade às colheitas para consultar receita, custos, saldo estimado e produção por canteiro. O Diário da horta inclui também rega, chuva e despesas. Os novos registos locais fazem parte dos backups completos e da Lixeira.

## 🛠️ Stack Tecnológica

