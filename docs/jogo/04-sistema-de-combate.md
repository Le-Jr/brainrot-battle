# 04 · Sistema de combate

O combate imita o *feeling* de *Street Fighter II*, com ideias de jogos mais novos (Impacto e defesa perfeita de *SF6*, cancelamento e quique na parede de *Guilty Gear Strive*, especiais por direção dos *platform fighters*): rodando sempre a 60 atualizações por segundo, com golpes que têm início, frames ativos e recuperação, defesa alta/baixa, correntes, cancelamentos em especial, juggle e uma barra de especial com três níveis de uso.

Código: [`src/game/combat/`](../../src/game/combat).

## Rounds

- Cronômetro de **99 segundos**. Vence quem ganhar **2 rounds** (no máximo 5 rounds, se houver empates).
- **K.O.** dispara uma câmera lenta de 80 frames antes do fim do round.
- **Tempo esgotado:** vence quem tiver mais vida; vida igual dá empate.
- **Perfeito:** vencer o round com a vida cheia. O locutor anuncia e o XP ganho aumenta.
- As medalhas ao lado do cronômetro mostram como cada round foi vencido: **K** (K.O.), **S** (Super), **P** (perfeito) ou **T** (tempo).

## Golpes normais

Tempos em frames (60 por segundo). O dano é multiplicado pela **força** do atacante e dividido pela **defesa** de quem apanha.

| Golpe | Comando | Início / ativo / recuperação | Dano | Altura | Notas |
|-------|---------|------------------------------|------|--------|-------|
| Soco | Soco | 3 / 3 / 8 | 5 | média | Rápido, começa correntes |
| Chute | Chute | 6 / 4 / 13 | 8 | média | Pesado |
| Soco agachado | ↓ + Soco | 3 / 3 / 8 | 4 | média | |
| Rasteira | ↓ + Chute | 6 / 4 / 16 | 7 | **baixa** | Derruba |
| Soco no ar | Soco no pulo | 3 / 7 | 6 | **alta** | |
| Chute no ar | Chute no pulo | 4 / 9 | 8 | **alta** | |
| Soco forte | → + Soco | 8 / 4 / 15 | 10 | **alta** | Investe para frente, alcance +8 px |
| Chute ascendente | ↑ + Chute | 5 / 10 / 28 | 12 | média | Salta e lança para juggle; sem invencibilidade |
| Uppercut | ↑ + Soco ou → ↓ ↘ + Soco | 3 / 9 / 30 | 11 | média | Invencível nos primeiros frames, lança para juggle |
| Gancho | ← + Soco | 7 / 4 / 14 | 7 | média | |
| Chute forte | → + Chute | 9 / 4 / 16 | 9 | média | Avança |
| Machado | ← + Chute | 15 / 4 / 15 | 10 | **alta** | Crava no chão quem está no ar |
| Ombrada | Dash + Soco | 5 / 6 / 15 | 9 | média | Derruba |
| Carrinho | Dash + Chute | 6 / 8 / 17 | 7 | **baixa** | Derruba |
| Cravada aérea | ↓ + Soco no pulo | 6 / 8 | 8 | **alta** | Quique no chão |
| Mergulho | ↓ + Chute no pulo | 4 / até pousar | 7 | **alta** | Desce na diagonal |
| Chute aéreo alto | ↑ + Chute no pulo | 4 / 8 | 6 | média | Continua combos aéreos |
| Impacto | Soco + Chute (¼ barra) | 20 / 5 / 22 | 14 | média | Absorve 1 golpe, joga na parede |
| Agarrão | Perto + → + Chute | – | 13 | indefensável | Só funciona com os dois no chão; dá para escapar |

## Dash

Dois toques na mesma direção horizontal, separados por uma soltura e em até 12 frames, iniciam uma arrancada de 12 frames. O avanço usa 2,8× a velocidade de caminhada; o recuo, 2,4×. Só começa no chão, fora de ataques e atordoamentos. Não concede invencibilidade, defesa nem cancelamento durante o dash.

## Defesa

- Segure **para trás** para defender. Golpes **baixos** só são defendidos agachado; golpes **altos** só em pé; os **médios** de qualquer jeito.
- Defender gasta um pouco de vida nos especiais (**chip damage**, 1 ponto, sem nunca matar) e empurra os dois lutadores.
- **Defesa perfeita:** começar a segurar para trás até 6 frames antes do golpe evita o chip, enche mais a barra e libera o lutador antes.
- No ar não dá para defender.

## Contra-golpes

- **CONTRA!** Acertar o rival no meio do golpe dele causa +20% de dano e mais atordoamento.
- **Posturas de contra-ataque** (alguns ← + Especial): absorvem o golpe, congelam o atacante e respondem. O escudo do Bri Bri também devolve projéteis.
- **Armadura:** Impacto absorve um golpe pela metade do dano durante a preparação. Agarrões atravessam.
- **Escape de agarrão:** → ou ← + Chute nos primeiros 9 frames separa os dois sem dano. A CPU também escapa (8%, 25% ou 45% das vezes, conforme a dificuldade).

## Golpes simultâneos

- Os golpes do frame são todos lidos antes de qualquer um ser aplicado: se os dois encostam juntos, **os dois acertam** (troca). Nenhum lado tem prioridade.
- Se a troca derruba os dois, é **DUPLO K.O.** e o round termina empatado.
- Depois do K.O., projéteis que ainda estão no ar não machucam mais ninguém.
- O contador de combo zera quando o rival se recupera; acertar alguém que só pulou começa um combo novo.

## Combos

| Mecânica | Como funciona |
|----------|---------------|
| **Correntes** | Quando um golpe encosta no rival (acertando ou sendo defendido), apertar outro botão emenda o próximo golpe na hora. Tabela em [03-controles-e-comandos.md](03-controles-e-comandos.md#correntes-e-cancelamentos). |
| **Cancelamento** | Soco, soco agachado, chute e soco forte podem ser cancelados num especial, EX ou Super assim que conectam. Aparece um anel azul no lugar. |
| **Buffer** | O último botão fica guardado por 10 frames. |
| **Juggle** | O uppercut e o chute ascendente lançam o rival com até **5 acertos** no ar. Emendar um golpe aéreo persegue o rival lançado. O limite não recarrega dentro do combo. |
| **Combos próprios** | Dois por lutador (`COMBOS`): o último golpe causa +25% e lança, joga na parede ou crava no chão. |
| **Quique** | Na parede ou no chão, **uma vez por combo**, o rival volta e pode ser atingido de novo. |
| **Caos Cancel** | Soco + Chute depois de encostar, por ½ barra: cancela tudo e deixa o rival a meia velocidade por 30 frames. |
| **Escalonamento** | Cada acerto do combo causa `max(20%, 100% − 14% × acertos já recebidos)` do dano. Combos longos perdem força. |
| **Locutor** | Aos 3, 5, 7 e 10 acertos aparecem **COMBO!**, **SUPER COMBO!**, **ULTRA COMBO!** e **BRAINROT COMBO!!**. |

## Barra de especial

- Acertar enche `dano × 1,3`, apanhar enche `dano × 0,8`. Defender também dá um pouco (+3 para quem atacou, +2 para quem defendeu).
- A barra tem quatro partes: **25%** paga um **Impacto**; **50%** paga um **EX** ou um **Caos Cancel**; **100%** dispara o **Super** (basta apertar Especial com a barra cheia).
- O texto ao lado da barra diz o que já dá para usar: IMPACTO, EX/CAOS ou SUPER!.

## Especiais

Além do especial normal de cada personagem, ↑ + Especial dá um ataque ascendente (6 frames de início, ativo até o frame 17, recuperação mínima de 40 frames e até pousar); ↓ + Especial dá um ataque deslizante baixo (9 frames de início, ativo até o frame 19, termina no frame 34). Ambos derrubam; o ascendente lança para juggle. As versões preservam EX, Super e cancelamentos direcionais. Não dão invencibilidade.

Avanço, recuo e ar são golpes próprios de cada lutador, definidos em [`combat/moves.js`](../../src/game/combat/moves.js) e listados em [05-personagens.md](05-personagens.md#especiais-por-direção-e-combos-próprios).

Só um projétil de cada lutador fica na tela por vez. Projéteis que se chocam se anulam (bombas e meteoros explodem).

| Tipo | Dono | Normal | EX | Super |
|------|------|--------|----|-------|
| `wave` | Tralalero | Onda (10 de dano) | Derruba | Onda gigante (24), derruba |
| `bat` | Tung | Investida com o taco (12) | Até 2 acertos | Até 3 acertos rápidos |
| `bomb` | Bombardiro | Bomba em arco (11), explode no chão | 2 bombas | 3 bombas |
| `spin` | Ballerina | Pirueta com até 4 acertos (4 cada) | Até 5 acertos | Até 6 acertos (5 cada) |
| `quake` | Patapim | Onda de terra **baixa** (11) | Mais rápida | Gigante (24) |
| `banana` | Chimpanzini | Bananarangue que volta (9) | Mais rápido | Gigante (22), derruba |
| `slash` | Assassino | Some, reaparece atrás do rival e corta (12) | Mais dano | Corte de 28 |
| `clock` | Lirilì | Relógio lento que **congela** o rival por 52 frames (7) | Congela 70 frames | Congela 90 frames (18) |
| `ring` | Saturnita | Anel cósmico (11) | Mais rápido | **Chuva de 3 meteoros** sobre o rival |

## Hitboxes medidas dos sprites

As caixas de colisão saem do próprio desenho, para que o golpe acerte onde ele aparece:

1. **Hurtbox (corpo):** o retângulo opaco da pose parada, encolhido 12% de cada lado. A altura agachado vem da pose agachada.
2. **Caixa de ataque:** os pixels da pose de ataque que passam da frente do corpo. A caixa vai do corpo até o pixel mais distante, numa faixa em volta da ponta do membro.
3. Se uma pose não tem membro visível, o jogo usa os valores reserva de `ATK`.
4. A **separação** entre os lutadores usa os centros das hurtboxes, então ninguém fica um dentro do outro.

Aperte **Tab** em qualquer luta para ver as hurtboxes em azul e as caixas de ataque ativas em vermelho.

## Sensação de impacto

- **Hit-stop:** 4 frames na defesa, 6 num acerto leve e 9 num acerto pesado.
- **Tremor de tela** proporcional ao golpe (desligado com "reduzir movimento").
- Faíscas próprias para acerto leve, pesado, contra e defesa; arcos de corte que acompanham a caixa de ataque; o atingido treme durante o hit-stop.
- Texto flutuante, rastros e flash branco no lutador atingido. A câmera aproxima de leve no K.O. e no Super, cuja faixa mostra o rosto do lutador (movimento desligado com "reduzir movimento").
- **EX:** flash azul-claro na tela. **Super:** a tela escurece e aparece uma faixa na cor do personagem com o nome do golpe.

## IA dos oponentes

A CPU decide de tempos em tempos (o "tempo de reação") e segue regras por nível:

| Nível | Reação (frames) | Chance de defender | Agressividade | Uso de especial | Anti-aéreo | Continua correntes |
|-------|-----------------|--------------------|---------------|-----------------|------------|--------------------|
| Fácil | 24 a 48 | 22% | 35% | 25% | 8% | 15% |
| Normal | 14 a 28 | 50% | 55% | 35% | 30% | 45% |
| Difícil | 7 a 14 | 78% | 72% | 45% | 55% | 80% |

Ela também:

- defende **alto ou baixo** conforme o golpe que está vindo (e decide uma vez por ameaça);
- usa o **uppercut como anti-aéreo** quando você pula perto;
- **agarra** quando você fica colado;
- continua as próprias correntes (soco → chute/soco forte, soco agachado → rasteira, chute → especial ou uppercut);
- termina os **combos próprios** e combos aéreos, mais vezes nos níveis altos;
- pula armadilhas e evita bater em quem está em postura de contra-ataque;
- gasta a barra em **EX, Super, Impacto e Caos Cancel**;
- fica mais forte ao longo da campanha (bônus de `+12%` de defesa e `+10%` de correntes por ponto de *boost*).
