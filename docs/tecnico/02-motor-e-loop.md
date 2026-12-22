# 02 · Motor: loop, cenas, entrada e estado

## API pública

```ts
import { createGame } from '@/game';

const game = createGame({
  canvas,                       // <canvas width=640 height=360>
  fontFamily: pixelFont.style.fontFamily,
  assetBase: '/atlases',        // padrão
  autoStart: true,              // inicia o requestAnimationFrame quando carregar
  keyboardTarget: window,       // null desliga o teclado (usado nos testes)
  intro: true,                  // abertura Tupinicode antes do título (false nos testes)
});

await game.ready;               // fonte + atlas carregados
game.setMusic(false);
game.setNarrator(true);
game.pressButton('T_p');        // botões virtuais do toque
game.releaseButton('T_p');
const off = game.on('voice', (ligado) => { /* narrador mudou nas OPÇÕES */ });
game.destroy();
```

## Boot

1. `initCanvas(canvas)` liga o contexto 2D principal e desliga a suavização de imagem.
2. Com `intro` (padrão), `go(Intro)` e o loop começa **na hora**: a tela de carregamento já anima enquanto o resto chega.
3. Espera a fonte (no máximo 2,5 s) **e** decodifica os 9 atlas de `/atlases/<id>.png`. Depois roda `XP.load()`, `VO.init()` e `buildLogo()` e marca `Intro.assetsReady`.
4. A `Intro` pinta os cenários com `buildNextStage()`, **um por quadro** (25 a 45 ms cada, cerca de 0,4 s no total), e mostra o progresso no CRT.
5. Sem a abertura (`intro: false`, usado nos testes e nas ferramentas), `buildStages()` pinta tudo de uma vez e o jogo começa direto no `Title`.

## Loop de passo fixo

[`core/scene.js`](../../src/game/core/scene.js)

```js
function frame(now) {
  acc += Math.min(100, now - last);
  while (acc >= 1000 / 60 && n < 4) { step(); acc -= 1000 / 60; n++; }
  prepareFrame();   // tudo é desenhado em 320×180 lógicos, na densidade da tela
  scene.draw();
  raf = requestAnimationFrame(frame);
}
function step() { tick++; scene.update(); pressedQ.clear(); }
```

- A lógica roda sempre a **60 passos por segundo**, seja qual for a taxa do monitor, com no máximo 4 passos de recuperação por quadro.
- `pressedQ` guarda as teclas que desceram desde o último passo: é assim que o jogo detecta "acabou de apertar".

### Fluidez e desempenho

- Em telas de ~60 Hz cada quadro vale exatamente um passo, sem pular nem repetir. Em telas mais rápidas, `blend` diz onde o quadro cai entre os dois últimos passos e a luta interpola posições e câmera.
- Se os quadros atrasam por algum tempo, a densidade do canvas cai para 75% e depois 50% (`setQuality`); se isso não ajudar, volta e não tenta mais. Engasgos isolados e cenas com `loading` (abertura e VS) não contam.
- `layer()` guarda como imagem pronta o que não muda (textos, molduras do HUD). `bakeStage()` reamostra os cenários uma vez para a resolução da tela.
- As poses e os efeitos são preparados aos poucos na tela de VS e na abertura do round (`warm`).

### Por que não Phaser

Medido em 22/12/2026 com o Phaser 4.3.0 (WebGL). Os mesmos 240 quadros de uma luta (cerca de 25 imagens e 284 retângulos cada) foram gravados do motor e redesenhados em Canvas 2D puro e no Phaser. O motor completo roda a luta de verdade, com lógica e IA. Chromium headless, sem limite de quadros quando há GPU:

| Cenário | Motor completo | Só desenho, Canvas 2D | Só desenho, Phaser |
|---------|----------------|-----------------------|--------------------|
| GPU, 1920×1080 | 2.051 fps | 1.941 fps | 3.778 fps |
| GPU, CPU 4× mais lenta | 557 fps | 648 fps | 1.019 fps |
| Sem GPU, 1280×720 (limite de 60) | 60 fps | 60 fps | 9 fps |

O Phaser desenha de 1,6 a 1,9 vez mais rápido com GPU, mas o jogo precisa de 60 fps e já tem folga de 9 vezes no pior caso com GPU. Sem aceleração, o WebGL emulado fica injogável. A troca ainda somaria 1,5 MB de JavaScript (408 KB com gzip) e exigiria reescrever cenas, texto, HUD e testes headless. Clipes, textos e traços ficaram fora da gravação, e não houve medida em celular. Vale reavaliar se o jogo passar a usar shaders, luz dinâmica ou milhares de partículas.

## Cenas

Uma cena é um objeto simples com `update()`, `draw()` e, opcionalmente, `enter()`. `go(cena)` troca a cena atual. Toda cena tem um `id` (usado nos testes e útil para depurar). Cenas com parâmetros são fábricas:

| Cena | Arquivo | Tipo |
|------|---------|------|
| `Intro` | `scenes/intro.js` | objeto (carregamento, logo, crédito, aviso) |
| `Title` | `scenes/title.js` | objeto (slam, START, menu) |
| `Options`, `Moves` | `scenes/options.js`, `scenes/moves.js` | objeto |
| `Select`, `CarSelect` | `scenes/select.js`, `scenes/car-select.js` | objeto |
| `VS(c1, c2, cenário, opts, rótulo)` | `scenes/vs.js` | fábrica |
| `FightScene(fight, aoTerminar)` | `scenes/fight-scene.js` | fábrica (pausa com continuar/reiniciar/hitboxes/sair + Tab) |
| `StageSelect(c1, c2, opts, rótulo)` | `scenes/stage-select.js` | fábrica (escolha do cenário no versus) |
| `Result(f, lado, opts, xp)` | `scenes/result.js` | fábrica |
| `Travel(de, para, próximo)` | `scenes/travel.js` | fábrica |
| `Cutscene(painéis, próximo, rival)` | `scenes/cutscene.js` | fábrica |
| `BonusResult(...)` | `scenes/bonus-result.js` | fábrica |
| `Continue`, `Ending` | `scenes/continue.js`, `scenes/ending.js` | objeto |

O encadeamento da campanha (viagem → cutscene → VS → luta → resultado → bônus → …) fica em [`scenes/flow.js`](../../src/game/scenes/flow.js): `goTravel`, `goVs`, `arcadeNext`, `startBonus` e `onMatch`.

## Entrada

[`core/input.js`](../../src/game/core/input.js)

- `keys`: teclas seguradas agora (`KeyboardEvent.code`). `pressedQ`: teclas que desceram neste passo.
- Os botões de toque são "teclas virtuais" (`T_left`, `T_p`, `T_start`…), então o resto do código não distingue teclado de toque.
- `PADS` mapeia ações para teclas: `p1` (WASD + JKL + toque), `p1x` (setas + ZXC), `p2` (setas + BNM/Numpad).
- `readPad('p1', 'p1x')` devolve `{ left, right, up, down, p, k, s }` (segurado) e `{ pleft, …, pp, pk, ps }` (acabou de apertar).
- Listas prontas: `CONFIRM`, `CONFIRM2` (2P), `START`.
- `attachKeyboard(window)` adiciona os listeners e devolve a função que os remove. As teclas de jogo têm `preventDefault()` (para a página não rolar), exceto quando o foco está num botão da página.

## Estado

[`state.js`](../../src/game/state.js)

| Objeto | Campos |
|--------|--------|
| `SET` | `music` (volume da música, 0 a 0,63) |
| `S` | `mode` (`arcade`/`versus`/`bonus`/`training`), `diff` (0 a 2), `p1`, `p2` (índices no elenco), `ladder` e `li` (ordem sorteada dos rivais e a luta atual, 0 a 7, onde 7 é o chefe), `loc` (posição no mapa), `bdone` (bônus já jogados), `car` (último carro do modo bônus) |
| `DEBUG` | `showBox` (visualizador de hitboxes, tecla Tab) |

## Eventos motor → página

[`events.js`](../../src/game/events.js) é um barramento mínimo (`on`/`emit`). Hoje só existe o evento `voice`, emitido quando o narrador é ligado ou desligado em OPÇÕES, para o botão NARRADOR da página acompanhar.
