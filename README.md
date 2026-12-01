# 🚀 Missão Marte: Do Planeta Deserto à Cidade Cúpula (Ano 0 a 100+)

Simulador e apresentação interativa em **Tela Cheia (Full Screen)** desenvolvida para aulas do **Ensino Médio**, demonstrando passo a passo como a **Física, Química, Biologia e Geografia** permitem transformar Marte de um deserto gelado em uma metrópole autônoma sob cúpula.

Funciona **100% offline** (sem dependências de CDN ou servidores locais — basta abrir o `index.html` diretamente no navegador) e também online via **GitHub Pages** (`felipebleh.github.io/base-marte`).

---

## ✨ Recursos Interativos e Controles Ambientais

- **Palco Animado em Tempo Real (HTML5 Canvas 60fps HiDPI):**
  - Corte esquemático dinâmico exibindo atmosfera, superfície da cratera, geleira de água subterrânea e tubo de lava vulcânico.
  - Animações evolutivas contínuas: pouso da nave *Starship*, sonda térmica *RodWell* e usina *Sabatier*, guindaste laser de impressão 3D com faíscas e deflexão de raios cósmicos, biodomos com fotossíntese, elevador pressurizado, trem *Maglev* subterrâneo e a Grande Cúpula da Cratera.
- **☀️ 🌅 🌙 Ciclo Dia / Pôr do Sol / Noite:**
  - Alterna a iluminação marciana em tempo real — incluindo o real pôr do sol azulado de Marte, céu noturno com as luas Fobos e Deimos, luzes internas dos habitats e LEDs das estufas.
- **🌪️ Tempestade de Poeira:**
  - Dispara nuvens de poeira e rajadas de vento sobre a superfície, reduzindo a geração solar enquanto o reator nuclear *Kilopower* aumenta a potência para manter a base estável.
- **🔍 Modo Raio-X Subterrâneo:**
  - Ativa visão geológica em estilo scanner, destacando camadas rochosas, o lençol de gelo, o contorno estrutural do tubo de lava e dutos subterrâneos (água, energia elétrica, metano/oxigênio).
- **🎯 Hotspots Clicáveis (8 Estruturas Científicas):**
  - Clique nos pontos pulsantes no palco para inspecionar explicações e fórmulas de **Geleira Subterrânea**, **Tubo de Lava**, **Reator Kilopower**, **Sonda & Sabatier**, **Nave Starship**, **Habitat 3D**, **Biodomo Verde** e **Grande Cúpula**.
- **📊 Painel de Telemetria ao Vivo:**
  - Barras animadas de *Habitabilidade*, *Oxigênio*, *Proteção Radiológica* e *Alimentos*, acompanhadas de leituras de temperatura, pressão, radiação, potência elétrica e população (robôs e humanos).
- **🔊 Narração por Voz (pt-BR):**
  - Narração didática de cada período via *Web Speech API* (`speechSynthesis`) para apoiar a condução em sala de aula.
- **🧠 Quiz da Turma:**
  - Questionário interativo com 4 perguntas de Química, Física, Biologia e Ciências Planetárias, correção instantânea com explicação científica e pontuação final.
- **🖼️ Ilustrações Conceituais em Tela Cheia (Lightbox):**
  - 6 artes conceituais sincronizadas com cada período; clique na imagem para ampliá-la no projetor.

---

## 🧭 Linha do Tempo Didática (6 Períodos)

1. **Ano 0 (Hoje) — O Planeta:** *O que Marte já tem vs. O que falta?* (**Física & Geografia:** perda do campo magnético global e da atmosfera de $\text{CO}_2$).
2. **Anos 1 a 5 — Robôs e Água:** *Robôs Mineiros: Água, Energia e Oxigênio* (**Química:** eletrólise da água $2\text{H}_2\text{O} \rightarrow 2\text{H}_2 + \text{O}_2$ e Reação de Sabatier $\text{CO}_2 + 4\text{H}_2 \rightarrow \text{CH}_4 + 2\text{H}_2\text{O}$).
3. **Anos 5 a 15 — Escudo 3D:** *Casas Impressas em 3D com Terra de Marte* (**Física:** pressão atmosférica de $0{,}006\text{ atm}$, ponto de ebulição e blindagem de regolito contra radiação).
4. **Anos 15 a 30 — Astronautas:** *Chegada dos Humanos e Estufas Verdes* (**Biologia:** fotossíntese $6\text{CO}_2 + 6\text{H}_2\text{O} + \text{luz} \rightarrow \text{C}_6\text{H}_{12}\text{O}_6 + 6\text{O}_2$, hidroponia e ciclo fechado de suporte à vida).
5. **Anos 30 a 60 — Subterrâneo:** *Cidade em Cavernas Vulcânicas e Indústria* (**Química & Metalurgia:** proteção sob $20\text{ m}$ de basalto no tubo de lava e redução do óxido de ferro $\text{Fe}_2\text{O}_3$ em aço).
6. **Anos 60 a 100+ — Cidade Cúpula:** *A Grande Cúpula da Cratera* (**Física & Fisiologia:** paraterraformação, gravidade de $0{,}38g$ e uso de força centrípeta em centrífugas para saúde óssea e cardiovascular).

---

## 🧱 Arquitetura Modular

```text
base-marte/
├── index.html      # Interface Full Screen (Mission Control) e modais (Lightbox + Quiz)
├── style.css       # Design responsivo offline (CSS Grid/Flexbox, glassmorphism, alta legibilidade)
├── dados.js        # Banco pedagógico (window.MARS_DATA: 6 períodos, telemetria, 8 hotspots e quiz)
├── animacao.js     # Motor HTML5 Canvas 2D a 60fps (window.MarsAnimator) em espaço lógico 960×540
├── app.js          # Controlador da UI, linha do tempo, controles ambientais, voz e quiz
├── imagens/        # 6 ilustrações conceituais locais (.jpg) de cada período
└── README.md       # Documentação do projeto
```

Todos os scripts utilizam carregamento clássico (`window.MARS_DATA` e `window.MarsAnimator`) na ordem `dados.js` → `animacao.js` → `app.js`, garantindo compatibilidade total tanto em **GitHub Pages** quanto na abertura direta por arquivo local (`file://`) sem erros de CORS.

---

## ⌨️ Atalhos de Teclado para Sala de Aula / Projetor

| Tecla | Ação |
| :---: | :--- |
| **`→` / `←`** | Avança ou volta os períodos da linha do tempo |
| **`1`–`6`** | Pula diretamente para um período específico (1 a 6) |
| **`Espaço`** | Inicia ou pausa a **Evolução Automática** |
| **`F`** | Ativa ou sai do modo **Tela Cheia (Full Screen)** |
| **`D`** | Alterna o ciclo de iluminação (**Dia / Pôr do Sol / Noite**) |
| **`T`** | Ativa ou desativa a **Tempestade de Poeira** |
| **`X`** | Alterna o modo **Raio-X Subterrâneo** |
| **`R`** | Reanima a construção do período atual |
| **`N`** | Ativa ou interrompe a **Narração por Voz (pt-BR)** |
| **`Q`** | Abre o **Quiz da Turma** |
| **`ESC`** | Fecha a foto ampliada, o Quiz ou o card de inspeção de hotspot |

---

## 🌐 Como Executar

- **Localmente (Offline):** Clique duas vezes no arquivo `index.html` para abrir em qualquer navegador moderno (Chrome, Edge, Firefox ou Safari).
- **Online:** Acesse diretamente pelo **GitHub Pages** em `https://felipebleh.github.io/base-marte/`.
