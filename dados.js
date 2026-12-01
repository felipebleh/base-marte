/**
 * Base em Marte — Banco de Dados Pedagógico (Ensino Médio)
 * Script clássico compatível com file:// e GitHub Pages (sem módulos ES / CORS).
 * Expõe window.MARS_DATA com os 6 períodos evolutivos, 8 hotspots interativos
 * (coordenadas canônicas 960x540) e o Quiz da Turma (4 questões interdisciplinares).
 */
window.MARS_DATA = {
  periods: [
    {
      id: 1,
      timeLabel: "Ano 0 (Hoje)",
      shortName: "1. O Planeta",
      periodTag: "PERÍODO 1 • ANO 0 (DIAGNÓSTICO)",
      title: "O que Marte já tem vs. O que falta?",
      desc: "Marte é um deserto gelado com média de -60°C e atmosfera quase nula, mas esconde os ingredientes químicos da vida sob o solo. Antes de enviar humanos, mapeamos esses recursos naturais para fabricar no próprio planeta o que falta para sobreviver.",
      image: "imagens/1-planeta-marte.jpg",
      imageCaption: "Superfície marciana intocada: poeira rica em óxido de ferro, céu alaranjado de CO₂ rarefeito e enormes reservas de gelo de água escondidas sob o regolito.",
      animStatus: "🪐 Marte Intocado: Vento rarefeito de CO₂, radiação cósmica e gelo subterrâneo",
      narration: "Bem-vindos ao Ano Zero em Marte. Hoje, o planeta vermelho é um deserto gelado de menos sessenta graus Celsius, com atmosfera cem vezes mais fina que a da Terra e praticamente sem oxigênio. Mesmo assim, Marte guarda tesouros escondidos sob a poeira: grandes lençóis de gelo de água pura, ferro no solo e cavernas vulcânicas prontas para proteger a futura base.",
      metrics: {
        temp: "-60°C",
        pressure: "0,006 atm",
        o2: "0,1%",
        radiation: "250 mSv/ano",
        power: "0 kW",
        food: "0%",
        robots: "0",
        humans: "0",
        habitabilityPct: 5,
        o2Pct: 1,
        foodPct: 0,
        shieldPct: 0
      },
      leftBox: {
        title: "✅ O que JÁ TEM lá",
        items: [
          "• Gelo de água pura no subsolo (-10 m)",
          "• Ar com 95% de gás carbônico (CO₂)",
          "• Solo rico em ferro, silício e cavernas vulcânicas"
        ]
      },
      rightBox: {
        title: "❌ O que FALTA para humanos",
        items: [
          "• Oxigênio respirável (apenas 0,1% no ar)",
          "• Pressão atmosférica (100x menor que na Terra)",
          "• Escudo magnético contra radiação solar e cósmica"
        ]
      },
      science: {
        badge: "FÍSICA & GEOGRAFIA",
        subject: "Por que Marte perdeu sua atmosfera?",
        text: "Com metade do diâmetro da Terra e apenas 38% da nossa gravidade, o núcleo metálico de Marte esfriou rápido e desligou seu campo magnético global. Sem esse escudo protetor, o vento solar arrancou quase toda a atmosfera para o espaço, transformando um planeta com rios antigos em um deserto congelado."
      }
    },
    {
      id: 2,
      timeLabel: "Anos 1 a 5",
      shortName: "2. Robôs e Água",
      periodTag: "PERÍODO 2 • ANOS 1 A 5 (PRECURSORES)",
      title: "Robôs Mineiros: Água, Energia e Oxigênio",
      desc: "Foguetes autônomos pousam antes de qualquer tripulação trazendo minirreatores nucleares e fábricas químicas compactas. Robôs perfuram o subsolo para derreter gelo, produzindo água potável, oxigênio respirável e combustível metano para o retorno à Terra.",
      image: "imagens/2-missao-robotica.jpg",
      imageCaption: "Fase precursora totalmente robótica: pouso da nave Starship ao lado de sondas térmicas RodWell, painéis solares e reatores nucleares Kilopower.",
      animStatus: "🚀 Pouso da Starship + Sonda térmica derretendo gelo em O₂ e Metano (CH₄)",
      narration: "Nos primeiros cinco anos, apenas máquinas trabalham em Marte. Foguetes autônomos pousam trazendo reatores nucleares compactos e sondas térmicas que derretem o gelo enterrado sob o solo. Usando eletricidade, a fábrica química quebra a água em hidrogênio e oxigênio e combina o hidrogênio com o gás carbônico do ar para fabricar metano, enchendo os tanques antes da chegada humana.",
      metrics: {
        temp: "-60°C",
        pressure: "0,006 atm",
        o2: "20 t/ano (ISRU)",
        radiation: "250 mSv/ano",
        power: "120 kW",
        food: "0%",
        robots: "18",
        humans: "0",
        habitabilityPct: 22,
        o2Pct: 28,
        foodPct: 0,
        shieldPct: 12
      },
      leftBox: {
        title: "❄️ Extração de Água e Energia",
        items: [
          "• Sonda térmica RodWell derrete gelo subterrâneo",
          "• Reator nuclear Kilopower garante luz 24h (mesmo em tempestades)",
          "• Tanques criogênicos estocam água filtrada e oxigênio"
        ]
      },
      rightBox: {
        title: "🧪 Fábrica Química (ISRU)",
        items: [
          "• Eletrólise separa a água em H₂ e O₂ respirável",
          "• Reação de Sabatier junta H₂ com o CO₂ do ar marciano",
          "• Produz metano (CH₄) líquido para reabastecer foguetes"
        ]
      },
      science: {
        badge: "QUÍMICA",
        subject: "Eletrólise da Água e Reação de Sabatier",
        text: "Usando energia elétrica, a eletrólise quebra a molécula de água (2 H₂O → 2 H₂ + O₂), gerando oxigênio para os astronautas. Em seguida, a Reação de Sabatier combina o hidrogênio com o gás carbônico da atmosfera (CO₂ + 4 H₂ → CH₄ + 2 H₂O), fabricando combustível metano e reciclando água no próprio local."
      }
    },
    {
      id: 3,
      timeLabel: "Anos 5 a 15",
      shortName: "3. Escudo 3D",
      periodTag: "PERÍODO 3 • ANOS 5 A 15 (CONSTRUÇÃO)",
      title: "Casas Impressas em 3D com Terra de Marte",
      desc: "Antes da chegada das pessoas, guindastes robóticos aquecem a poeira marciana com lasers e micro-ondas para imprimir cúpulas de rocha fundida sobre módulos infláveis. Essa casca espessa cria abrigos pressurizados, aquecidos a 22°C e protegidos contra a radiação espacial.",
      image: "imagens/3-impressao-3d.jpg",
      imageCaption: "Impressora 3D robótica sinterizando regolito marciano camada por camada sobre um núcleo inflável pressurizado para erguer o escudo antirradiação.",
      animStatus: "🏗️ Guindaste Laser 3D fundindo casca protetora de 2 metros contra radiação",
      narration: "Entre cinco e quinze anos, a prioridade é construir abrigos realmente seguros. Braços robóticos usam a própria poeira do chão marciano, derretida por feixes de laser, para imprimir uma casca de pedra de dois metros de espessura ao redor de módulos infláveis. Por dentro, o habitat mantém pressão igual à da Terra e temperatura agradável de vinte e dois graus Celsius.",
      metrics: {
        temp: "+22°C (int)",
        pressure: "1,0 atm (int)",
        o2: "21% (int)",
        radiation: "45 mSv/ano",
        power: "450 kW",
        food: "10%",
        robots: "45",
        humans: "0",
        habitabilityPct: 50,
        o2Pct: 58,
        foodPct: 10,
        shieldPct: 72
      },
      leftBox: {
        title: "🛡️ Casca de Regolito Fundido",
        items: [
          "• Sinterização a laser usa 100% de solo local",
          "• Parede de 2 m bloqueia radiação solar e cósmica",
          "• Protege contra quedas de micrometeoritos"
        ]
      },
      rightBox: {
        title: "🎈 Núcleo Inflável Pressurizado",
        items: [
          "• Membrana multicamada de Kevlar e Vectran",
          "• Pressão interna mantida em 1,0 atm (igual à Terra)",
          "• Isolamento térmico mantém +22°C constantes"
        ]
      },
      science: {
        badge: "FÍSICA",
        subject: "Pressão Atmosférica e Ponto de Ebulição",
        text: "A temperatura de ebulição de um líquido depende da pressão atmosférica. Na pressão quase nula de Marte (0,006 atm), a água ferve perto de 0°C — muito abaixo dos 37°C do corpo humano! Sem um habitat pressurizado e vedado, a saliva e os fluidos corporais entrariam em ebulição instantânea."
      }
    },
    {
      id: 4,
      timeLabel: "Anos 15 a 30",
      shortName: "4. Astronautas",
      periodTag: "PERÍODO 4 • ANOS 15 A 30 (PIONEIROS)",
      title: "Chegada dos Humanos e Estufas Verdes",
      desc: "Com água estocada, energia estável e habitats blindados prontos, desembarcam os primeiros 24 astronautas pioneiros. Eles inauguram biodomos hidropônicos iluminados por LEDs para cultivar alimentos frescos e transformar o ar da base em um ciclo vivo.",
      image: "imagens/4-base-habitada.jpg",
      imageCaption: "Primeira base habitada em Marte: astronautas operando rovers pressurizados próximos aos habitats 3D interligados a biodomos geodésicos verdes.",
      animStatus: "🌱 Fotossíntese liberando O₂ nos Biodomos + Astronautas explorando a cratera",
      narration: "Finalmente, entre quinze e trinta anos, os primeiros vinte e quatro astronautas pisam na base já pronta e abastecida. Conectados aos habitats por túneis pressurizados, os biodomos hidropônicos produzem batata, soja, alface e microalgas sem precisar de solo tóxico. Assim, humanos e plantas formam um ecossistema fechado que recicla oxigênio, gás carbônico e quase toda a água.",
      metrics: {
        temp: "+22°C (int)",
        pressure: "1,0 atm (int)",
        o2: "21% (ativo)",
        radiation: "35 mSv/ano",
        power: "1,2 MW",
        food: "65%",
        robots: "80",
        humans: "24",
        habitabilityPct: 72,
        o2Pct: 80,
        foodPct: 65,
        shieldPct: 82
      },
      leftBox: {
        title: "🌿 Biodomos Hidropônicos",
        items: [
          "• Cultivo em solução nutritiva sem solo tóxico",
          "• Batata, soja, trigo, alface e espirulina (algas)",
          "• Cúpula com aerogel retém calor e filtra raios UV"
        ]
      },
      rightBox: {
        title: "♻️ Suporte à Vida Fechado",
        items: [
          "• Plantas absorvem o CO₂ expirado e liberam O₂",
          "• 95% da água (suor, umidade e urina) é purificada",
          "• Laboratórios médicos e exploração com rovers"
        ]
      },
      science: {
        badge: "BIOLOGIA",
        subject: "Fotossíntese e Ecossistema Fechado",
        text: "Nos biodomos, as plantas realizam fotossíntese (6 CO₂ + 6 H₂O + luz → C₆H₁₂O₆ + 6 O₂), usando exatamente o gás carbônico que os astronautas expiram. Em troca, entregam oxigênio puro e carboidratos nutritivos, criando um miniecossistema autossustentável longe da Terra."
      }
    },
    {
      id: 5,
      timeLabel: "Anos 30 a 60",
      shortName: "5. Subterrâneo",
      periodTag: "PERÍODO 5 • ANOS 30 A 60 (EXPANSÃO)",
      title: "Cidade em Cavernas Vulcânicas e Indústria",
      desc: "Para abrigar centenas de moradores com máxima segurança, engenheiros vedam e pressurizam gigantescos tubos de lava subterrâneos sob 20 metros de rocha sólida. A base passa a extrair ferro do solo vermelho para fabricar aço, vidro, painéis solares e trens elétricos no próprio planeta.",
      image: "imagens/5-cidade-subterranea.jpg",
      imageCaption: "Cidade subterrânea construída dentro de um tubo de lava marciano pressurizado, com prédios iluminados, fazendas verticais e transporte elétrico.",
      animStatus: "🚇 Elevador Pressurizado, Trem Maglev no Tubo de Lava e Siderurgia Marciana",
      narration: "Entre trinta e sessenta anos, a pequena estação científica cresce e se transforma em uma cidade subterrânea para quatrocentos moradores. Ao vedar antigos tubos de lava vulcânica, vinte metros de rocha natural bloqueiam quase toda a radiação cósmica e protegem contra tempestades de poeira. Na superfície e no subsolo, fornos industriais transformam a ferrugem do solo marciano em aço e vidro.",
      metrics: {
        temp: "+23°C (subsolo)",
        pressure: "1,0 atm",
        o2: "21% (ciclo)",
        radiation: "3 mSv/ano",
        power: "12 MW",
        food: "88%",
        robots: "250",
        humans: "400",
        habitabilityPct: 90,
        o2Pct: 92,
        foodPct: 88,
        shieldPct: 99
      },
      leftBox: {
        title: "🚇 Vida no Tubo de Lava",
        items: [
          "• 20 m de rocha basáltica garantem proteção total",
          "• Bairros pressurizados, praças e fazendas verticais",
          "• Trem elétrico Maglev liga setores subterrâneos"
        ]
      },
      rightBox: {
        title: "🏭 Indústria Local Marciana",
        items: [
          "• Siderurgia converte óxido de ferro do solo em aço",
          "• Produção local de vidro, cerâmica e painéis solares",
          "• Menor dependência de cargas enviadas da Terra"
        ]
      },
      science: {
        badge: "QUÍMICA & METALURGIA",
        subject: "Redução do Óxido de Ferro (Fe₂O₃) em Aço",
        text: "Marte tem cor avermelhada porque seu solo é abundante em óxido de ferro III (Fe₂O₃), a mesma composição da ferrugem. Por meio de reações de oxirredução em fornos de alta temperatura com hidrogênio ou carbono, retiramos o oxigênio do minério para obter ferro metálico e aço estrutural para expandir a cidade."
      }
    },
    {
      id: 6,
      timeLabel: "Anos 60 a 100+",
      shortName: "6. Cidade Cúpula",
      periodTag: "PERÍODO 6 • ANOS 60 A 100+ (METRÓPOLE)",
      title: "A Grande Cúpula da Cratera (Cidade Autônoma)",
      desc: "Uma cúpula geodésica monumental cobre toda a cratera central, criando um microclima pressurizado de céu azulado, árvores, lago artificial e ar respirável. Com 2.500 cidadãos e autossuficiência total de energia e alimentos, nasce a primeira metrópole autônoma fora da Terra.",
      image: "imagens/6-cidade-cupula.jpg",
      imageCaption: "Visão panorâmica da Grande Cúpula da Cratera: cidade futurista transparente com parques arborizados, lago, torres habitacionais e espaçoporto ativo.",
      animStatus: "✨ Microclima azul sob a Grande Cúpula: parques, lago e cidade 100% autônoma",
      narration: "Após sessenta a cem anos de ciência e engenharia, uma cúpula geodésica gigantesca sela toda a cratera central de Marte. Lá dentro, dois mil e quinhentos moradores caminham com roupas comuns entre árvores, lagos e escolas, respirando ar produzido pelo próprio ecossistema da cidade. Como a gravidade marciana é apenas trinta e oito por cento da terrestre, centros esportivos giratórios usam força centrípeta para manter ossos e corações saudáveis.",
      metrics: {
        temp: "+24°C (cúpula)",
        pressure: "1,0 atm",
        o2: "21% (ecossist.)",
        radiation: "2 mSv/ano",
        power: "85 MW",
        food: "100%",
        robots: "1.000+",
        humans: "2.500",
        habitabilityPct: 100,
        o2Pct: 100,
        foodPct: 100,
        shieldPct: 100
      },
      leftBox: {
        title: "🏙️ Sob a Grande Cúpula",
        items: [
          "• Paraterraformação cria parque com árvores e lago",
          "• Cidadãos caminham sem traje espacial no dia a dia",
          "• Escolas, universidades e hospital com centrífuga"
        ]
      },
      rightBox: {
        title: "🚀 Metrópole Autossuficiente",
        items: [
          "• 100% autônoma em energia, água e alimentos",
          "• Primeira geração de humanos nascidos em Marte",
          "• Espaçoporto serve de ponte ao Cinturão de Asteroides"
        ]
      },
      science: {
        badge: "FÍSICA & FISIOLOGIA",
        subject: "Gravidade de 0,38g e Força Centrípeta",
        text: "Na gravidade de 3,72 m/s² (0,38g), um salto alcança quase três vezes mais altura, mas a menor sobrecarga reduz massa óssea e muscular ao longo dos anos. Para compensar, academias e alas hospitalares giratórias aplicam força centrípeta (Fc = m·v²/R), simulando a gravidade terrestre de 1g."
      }
    }
  ],

  hotspots: [
    {
      id: "ice_glacier",
      minPeriod: 1,
      maxPeriod: 6,
      x: 150,
      y: 425,
      r: 52,
      label: "Geleira Subterrânea",
      category: "GEOLOGIA & HIDROLOGIA",
      title: "Lençol de Gelo de Água Subterrâneo",
      description: "Sob camadas de poeira marciana existem vastas geleiras de água pura preservadas do vácuo. Essa reserva subterrânea é a base de toda a colonização: fornece água potável, oxigênio respirável e hidrogênio para combustível.",
      formula: "H₂O(s) + calor → H₂O(l)  |  Profundidade: -10 m a -30 m"
    },
    {
      id: "lava_tube",
      minPeriod: 1,
      maxPeriod: 6,
      x: 640,
      y: 445,
      r: 65,
      label: "Tubo de Lava",
      category: "GEOLOGIA & ENGENHARIA",
      title: "Caverna Vulcânica → Cidade Subterrânea",
      description: "Nos períodos iniciais, o tubo de lava é uma caverna basáltica vazia formada por antigos rios de magma. A partir do Período 5, suas paredes são vedadas e pressurizadas sob 20 metros de rocha sólida, virando bairros livres de radiação com fazendas verticais e trem Maglev.",
      formula: "Blindagem: ~20 m de basalto → Atenuação > 98% da radiação cósmica"
    },
    {
      id: "kilopower",
      minPeriod: 2,
      maxPeriod: 6,
      x: 68,
      y: 270,
      r: 34,
      label: "Reator Kilopower",
      category: "FÍSICA NUCLEAR",
      title: "Minirreator Nuclear Kilopower + Fazenda Solar",
      description: "Marte recebe apenas 43% da luz solar da Terra e sofre tempestades globais de poeira que escurecem os painéis fotovoltaicos por semanas. O reator de fissão Kilopower garante eletricidade contínua 24h por dia para manter aquecimento e suporte à vida sempre ligados.",
      formula: "²³⁵U + n → Fissão + Calor → Motor Stirling → Energia contínua (kW–MW)"
    },
    {
      id: "rodwell_sabatier",
      minPeriod: 2,
      maxPeriod: 6,
      x: 195,
      y: 265,
      r: 42,
      label: "Sonda & Sabatier",
      category: "QUÍMICA (ISRU)",
      title: "Sonda Térmica RodWell e Usina Sabatier",
      description: "A sonda RodWell perfura até a geleira e cria uma bolsa de água líquida bombeada à superfície. Na usina química, a eletrólise gera O₂ e H₂, e o reator Sabatier combina H₂ com o CO₂ do ar marciano para sintetizar metano (CH₄), o combustível dos foguetes.",
      formula: "2 H₂O → 2 H₂ + O₂   |   CO₂ + 4 H₂ → CH₄ + 2 H₂O"
    },
    {
      id: "starship",
      minPeriod: 2,
      maxPeriod: 6,
      x: 865,
      y: 225,
      r: 48,
      label: "Nave Starship",
      category: "AEROESPACIAL",
      title: "Espaçoporto e Nave Reutilizável Starship",
      description: "Construída em aço inoxidável sobre uma pista de regolito vitrificado, a nave transporta robôs, módulos e tripulações entre a Terra e Marte. Graças ao combustível metano-oxigênio produzido localmente, ela pode ser reabastecida para voltar para casa.",
      formula: "CH₄ + 2 O₂ → CO₂ + 2 H₂O + Energia (Motores Raptor)"
    },
    {
      id: "habitat_3d",
      minPeriod: 3,
      maxPeriod: 6,
      x: 430,
      y: 255,
      r: 56,
      label: "Habitat 3D",
      category: "FÍSICA & MATERIAIS",
      title: "Habitat Pressurizado com Escudo Impresso em 3D",
      description: "Um núcleo inflável de Vectran mantém 1 atm de pressão e +22°C no interior, enquanto braços robóticos sinterizam poeira marciana a laser por fora. A casca de 2 metros de pedra fundida desvia raios cósmicos, partículas solares e micrometeoritos.",
      formula: "P_externa = 0,006 atm (ebulição ~0°C) vs. P_interna = 1,0 atm (+22°C)"
    },
    {
      id: "biodome",
      minPeriod: 4,
      maxPeriod: 6,
      x: 635,
      y: 260,
      r: 54,
      label: "Biodomo Verde",
      category: "BIOLOGIA",
      title: "Estufa Geodésica e Hidroponia",
      description: "Coberta por painéis com aerogel isolante e equipada com LEDs de espectro otimizado, a estufa cultiva vegetais em água rica em nutrientes (livre dos percloratos tóxicos do solo). As plantas regeneram o ar da base convertendo CO₂ em O₂.",
      formula: "6 CO₂ + 6 H₂O + luz → C₆H₁₂O₆ + 6 O₂"
    },
    {
      id: "crater_dome",
      minPeriod: 6,
      maxPeriod: 6,
      x: 540,
      y: 120,
      r: 56,
      label: "Grande Cúpula",
      category: "FÍSICA & ECOLOGIA",
      title: "Cúpula Geodésica de Paraterraformação",
      description: "Em vez de esperar milênios para mudar o planeta inteiro, a paraterraformação cria um ecossistema terrestre dentro de uma cratera selada. Com pressão estável, árvores, lago e centrífugas médicas, os moradores vivem normalmente sem traje espacial.",
      formula: "g_Marte = 3,72 m/s² (0,38 g)  |  a_c = v² / R (gravidade artificial)"
    }
  ],

  quiz: [
    {
      id: 1,
      question: "Na fase robótica (Anos 1 a 5), como a base fabrica oxigênio respirável e combustível metano (CH₄) usando apenas recursos de Marte?",
      options: [
        "Queimando carvão mineral encontrado em crateras antigas de Marte.",
        "Filtrando diretamente o oxigênio do ar marciano, já que ele representa 78% da atmosfera.",
        "Fazendo eletrólise do gelo subterrâneo (2H₂O → 2H₂ + O₂) e combinando o H₂ com o CO₂ do ar na Reação de Sabatier.",
        "Trazendo toda a água líquida e o combustível prontos em tanques desde a Terra para sempre."
      ],
      correctIndex: 2,
      explanation: "Correto! A estratégia ISRU (Uso de Recursos In Situ) usa eletricidade para quebrar a água do gelo em H₂ e O₂ (eletrólise) e depois reage o H₂ com o CO₂ atmosférico (Reação de Sabatier: CO₂ + 4H₂ → CH₄ + 2H₂O), produzindo metano para os foguetes."
    },
    {
      id: 2,
      question: "Por que os habitats marcianos precisam ser pressurizados a ~1 atm, e qual cuidado os moradores precisam ter na gravidade de 0,38g?",
      options: [
        "Para impedir que o excesso de oxigênio externo exploda o abrigo; já a gravidade de 0,38g fortalece os ossos automaticamente.",
        "Porque a 0,006 atm a água ferve perto de 0°C (ebulição de fluidos corporais), e a baixa gravidade enfraquece ossos e músculos sem exercícios e centrífugas.",
        "Porque a pressão em Marte é 100 vezes maior que na Terra, esmagando o corpo; e 0,38g impede a luz solar de chegar ao chão.",
        "Apenas para manter o som audível dentro da base, pois a pressão baixa e a gravidade de 0,38g não afetam o corpo humano."
      ],
      correctIndex: 1,
      explanation: "Exato! Quanto menor a pressão atmosférica, menor o ponto de ebulição da água — a 0,006 atm, fluidos corporais ferveriam à temperatura do corpo. Além disso, em 0,38g (3,72 m/s²), exercícios resistivos e centrífugas (força centrípeta) evitam perda óssea e muscular."
    },
    {
      id: 3,
      question: "Nos Biodomos (Anos 15 a 30), qual processo biológico permite que plantas e astronautas mantenham um ecossistema fechado sustentável?",
      options: [
        "A fotossíntese, na qual as plantas absorvem o CO₂ expirado pelos humanos e, com água e luz, produzem glicose (alimento) e O₂.",
        "A fermentação alcoólica, que transforma a poeira de ferro do solo diretamente em oxigênio puro no escuro.",
        "A quimiossíntese solar, que converte gás nitrogênio puro em água líquida dentro das folhas.",
        "A respiração anaeróbica das raízes, que elimina a necessidade de luz e água dentro das estufas."
      ],
      correctIndex: 0,
      explanation: "Perfeito! Na fotossíntese (6CO₂ + 6H₂O + luz → C₆H₁₂O₆ + 6O₂), as plantas fecham o ciclo do carbono e do oxigênio com a tripulação, além de fornecer alimentos frescos via hidroponia."
    },
    {
      id: 4,
      question: "Por que a superfície de Marte sofre com alta radiação cósmica e por que os tubos de lava vulcânicos são ideais para a cidade do Período 5?",
      options: [
        "Porque Marte está mais perto do Sol do que a Terra, e os tubos de lava possuem rios de magma quente que derretem a radiação.",
        "Porque Marte não tem nuvens de chuva, e os tubos de lava são feitos de gelo transparente que reflete raios gama.",
        "Porque a gravidade de Marte atrai mais raios solares, e os tubos de lava criam um campo magnético artificial espontâneo.",
        "Porque Marte perdeu seu campo magnético global e quase toda a atmosfera; já os ~20 m de rocha basáltica dos tubos de lava oferecem blindagem natural contra a radiação."
      ],
      correctIndex: 3,
      explanation: "Excelente! Sem campo magnético global e com atmosfera rarefeita, partículas solares e raios cósmicos atingem o solo marciano com força (~250 mSv/ano). Viver sob cerca de 20 metros de basalto em um tubo de lava pressurizado reduz a radiação a níveis semelhantes aos da Terra."
    }
  ]
};
