# Parede

Webapp para controlar, de qualquer aparelho, uma tela projetada na parede: quadro, calendário, tarefas, relógio com despertador, lareira e dragão.

- **Controle:** https://br4gging.github.io/parede/
- **Tela** (no aparelho ligado ao projetor): https://br4gging.github.io/parede/tela.html

## Como usar

1. Abra a página da tela no aparelho do projetor e clique em **Iniciar tela**. Ela mostra um QR code.
2. Leia o QR com o celular. No menu do navegador, use **Adicionar à Tela de Início** para virar app.
3. Em **Ajustes**, arraste os cantos até a área livre da parede.

Na tela, a tecla `q` mostra o QR de novo e qualquer tecla para o despertador. Com `tela.html?auto` ela abre sem o botão inicial (para modo quiosque; o som depende da política de autoplay do navegador).

## Como funciona

Só arquivos estáticos, sem servidor próprio, build ou dependências.

- `core.js`: estado, criptografia, cliente MQTT, regra das rotinas e QR code
- `tela.*`: cenas, rotinas e despertador
- `controle.*` e `index.html`: o app de controle
- `dragao.*`: cena em WebGL2

Tela e controles trocam mensagens por dois retransmissores MQTT públicos (EMQX e HiveMQ). Tudo vai cifrado com AES-GCM de 256 bits. A chave é criada na tela e fica no trecho `#k=` do link, que o navegador não envia ao servidor. O estado mais novo vence (`rev`).

## Limites

- **Quem tem o link controla a tela** e lê tarefas e compromissos. Para revogar, apague os dados do site no aparelho da tela e pareie de novo.
- Os retransmissores são gratuitos e sem garantia. Eles não leem o conteúdo, mas veem IP, horário e tamanho das mensagens.
- Rotinas e despertador rodam na tela: ela precisa estar aberta, com o aparelho acordado. Não use como único despertador.
- As fotos ficam só no aparelho da tela, que precisa estar ligada para recebê-las. A miniatura vai no estado cifrado.
- Os compromissos são digitados no app. Ainda não há ligação com o Google Agenda.

## Testes

```bash
node --test tests/
```
