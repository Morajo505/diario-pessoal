# Diário Pessoal V0.1

Um diário pessoal instalável, responsivo e offline. O projeto é estático, sem dependências externas de JavaScript ou serviços de sincronização.

## Funcionalidades

- Relógio digital de 24 horas, data local e saudação por horário.
- Criação, edição, exclusão e pesquisa de registros por título, conteúdo e tags.
- Favoritos e arquivo.
- Armazenamento local no IndexedDB e backup JSON para exportação/importação.
- Interface escura responsiva, instalação como PWA e suporte offline.

## Privacidade

Os registros ficam no IndexedDB do navegador neste dispositivo. Não são enviados a um servidor nem incluídos no repositório. Backups JSON podem conter informações pessoais: mantenha-os em um local seguro e compartilhe-os somente com pessoas de confiança. A importação combina registros usando seus IDs e não apaga o conteúdo já armazenado.

Não há sincronização entre dispositivos nesta versão. Uma futura sincronização precisa de autenticação e armazenamento remoto seguros, e não será simulada no cliente.

## Publicar gratuitamente no GitHub Pages

1. Abra **Settings → Pages** neste repositório.
2. Em **Build and deployment**, escolha **Deploy from a branch**.
3. Selecione a branch `main` e a pasta `/(root)`, depois clique em **Save**.
4. Aguarde a publicação indicada nessa página. O endereço será `https://morajo505.github.io/diario-pessoal/`.

O `index.html` fica na raiz, e os caminhos relativos permitem que o app funcione no caminho de projeto do GitHub Pages. A instalação e o service worker exigem HTTPS; o GitHub Pages fornece HTTPS.

## Desenvolvimento

Não há etapa de build nem instalação de pacotes. Abra o projeto em um servidor local para testar IndexedDB, instalação e service worker (por exemplo, `python3 -m http.server 8000` e acesse `http://localhost:8000`). O service worker só é habilitado em HTTPS ou em `localhost`.
