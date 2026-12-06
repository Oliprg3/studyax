import type { ChapterStudyPayload, StudyDocument, TutorMessage } from '../types/study';

export const DEMO_DOCUMENT_ID = 'demo-ap-chem';
export const DEMO_CHAPTER_ID = 'demo-stoichiometry';

export const DEMO_STUDY_DOCUMENT: StudyDocument = {
  id: DEMO_DOCUMENT_ID,
  documentTitle: 'AP Chemistry — Core Stoichiometry',
  fileName: 'AP_Chem_Unit4_Stoichiometry.pdf',
  uploadedAt: '2026-12-06T00:00:00.000Z',
  isDemo: true,
  chapters: [
    {
      id: DEMO_CHAPTER_ID,
      chapterNumber: '04',
      title: 'Stoichiometry & Mole-to-Mole Ratios',
      subtopics: [
        'Balanced Molar Coefficients (2H₂ + O₂ → 2H₂O)',
        'Limiting vs. Excess Reagent Identification',
        'Theoretical Yield & Unreacted Conservation',
      ],
      subjectDomain: 'Chemistry',
      completed: false,
    },
    {
      id: 'demo-molarity',
      chapterNumber: '05',
      title: 'Solution Molarity & Dilution Equilibria',
      subtopics: [
        'Molar Concentration (M = n / V)',
        'Conservation of Moles During Dilution (M₁V₁ = M₂V₂)',
        'Ion Dissociation Ratios in Strong Electrolytes',
      ],
      subjectDomain: 'Chemistry',
      completed: false,
    },
  ],
};

export const DEMO_CHAPTER_PAYLOAD: ChapterStudyPayload = {
  chapterId: DEMO_CHAPTER_ID,
  summaryMarkdown: `### Balanced Equation & Molar Conservation

In the combustion synthesis of water:

$$2\\text{H}_2(g) + \\text{O}_2(g) \\longrightarrow 2\\text{H}_2\\text{O}(g)$$

The stoichiometric coefficients specify a strict **2 : 1 : 2** molar ratio. Every **1 mole** of $\\text{O}_2$ consumes exactly **2 moles** of $\\text{H}_2$ to form **2 moles** of $\\text{H}_2\\text{O}$.

### Connecting the 3D Reaction Chamber

- **Left Cluster (Reacting $\\text{H}_2$ & $\\text{O}_2$):** Molecules paired in exact $2:1$ cycles drift inward along the reaction bond lines to form bent $\\text{H}_2\\text{O}$ molecules in the product zone.
- **Coral Excess Zone (Unreacted Leftovers):** Whenever your $\\text{H}_2 : \\text{O}_2$ ratio deviates from $2:1$, the surplus molecules cannot find reaction partners and remain isolated in glowing coral ($\\text{Excess}$).
- **Limiting Reagent:** The reactant that reaches zero first terminates the reaction and alone determines the maximum moles of $\\text{H}_2\\text{O}$ produced:

$$n_{\\text{H}_2\\text{O}} = \\min\\!\\left(2\\left\\lfloor\\frac{n_{\\text{H}_2}}{2}\\right\\rfloor,\\; 2n_{\\text{O}_2}\\right)$$`
  ,
  misconceptions: [
    {
      id: 'misc-mass-vs-moles',
      title: 'Comparing Grams Instead of Moles',
      examTrap:
        'Assuming 10 g of H₂ and 10 g of O₂ gives equal molar amounts, or picking the smaller gram mass as the limiting reagent.',
      realityAndWhy:
        'Stoichiometric coefficients count particles (moles), never grams. Because $M(\\text{O}_2) = 32.0\\text{ g/mol}$ is $16\\times$ heavier than $M(\\text{H}_2) = 2.02\\text{ g/mol}$, 10 g of $\\text{O}_2$ is only $0.31\\text{ mol}$ while 10 g of $\\text{H}_2$ is $4.95\\text{ mol}$.',
    },
    {
      id: 'misc-smaller-moles',
      title: 'Picking the Smaller Initial Mole Value',
      examTrap:
        'Declaring whichever reactant starts with fewer moles is automatically the limiting reagent without dividing by its coefficient.',
      realityAndWhy:
        'You must divide each reactant’s moles by its balanced coefficient ($n / c$). With $3\\text{ mol H}_2$ and $2\\text{ mol O}_2$, $\\text{H}_2$ has more moles ($3 > 2$), yet $3/2 = 1.5 < 2/1 = 2$, so $\\text{H}_2$ still runs out first.',
    },
    {
      id: 'misc-excess-consumed',
      title: 'Adding Excess Reactant to Product Yield',
      examTrap:
        'Using total initial moles of both reactants to predict total product moles via mass addition shortcuts.',
      realityAndWhy:
        'Unreacted excess molecules remain chemically unchanged in the vessel (shown in coral in the 3D lab). Total mass is conserved across products plus unreacted excess, never products alone.',
    },
  ],
  examTricks: [
    {
      id: 'trick-ice-ratio',
      title: 'Coefficient-Normalized Ratio Test',
      formulaLatex: '\\text{Cycles } \\xi = \\min\\!\\left(\\frac{n_A}{a},\\; \\frac{n_B}{b}\\right)',
      condition: 'Valid for any irreversible reaction $aA + bB \\rightarrow cC$ with known initial moles.',
      shortcut:
        'Divide each starting mole count by its balanced coefficient. The smallest quotient is the reaction extent $\\xi$; multiply $\\xi$ by every product coefficient for instant theoretical yield.',
      unitTrap: 'Always convert mass (g), gas volume (L at STP), or molarity (M·L) into moles before dividing.',
    },
    {
      id: 'trick-excess-leftover',
      title: 'One-Line Excess Remaining Formula',
      formulaLatex: 'n_{\\text{excess, left}} = n_{\\text{initial}} - (c_{\\text{reactant}} \\cdot \\xi)',
      condition: 'Applies after identifying the limiting extent $\\xi$.',
      shortcut:
        'Subtract coefficient $\\times\\; \\xi$ from the excess reactant’s initial moles. At default $6\\text{ mol H}_2$ and $2\\text{ mol O}_2$, $\\xi = 2$, leaving $6 - 2(2) = 2\\text{ mol H}_2$ unreacted.',
      unitTrap: 'If the question asks for grams of excess left, multiply $n_{\\text{excess, left}}$ by molar mass at the final step.',
    },
    {
      id: 'trick-conservation-check',
      title: 'Rapid Mass Balance Sanity Check',
      formulaLatex: '\\sum m_{\\text{reactants, initial}} = m_{\\text{products}} + m_{\\text{excess, left}}',
      condition: 'Closed reaction vessel with zero gas escape.',
      shortcut:
        'Sum your calculated product mass and leftover excess mass; if it does not equal total initial reactant mass within rounding, re-check your molar ratio.',
    },
  ],
  sceneGraph: {
    conceptTitle: '2H₂ + O₂ → 2H₂O Stoichiometric Pairing',
    visualMetaphor:
      'Proportional diatomic H₂ (slate-blue) and O₂ (emerald) clusters combine in strict 2:1 cycles into bent H₂O molecules, isolating unreacted surplus in coral.',
    cameraPosition: [0, 5.6, 12.2],
    parameters: [
      {
        id: 'molesH2',
        label: 'Moles of H₂',
        min: 0,
        max: 12,
        step: 1,
        defaultValue: 6,
        unit: 'mol',
      },
      {
        id: 'molesO2',
        label: 'Moles of O₂',
        min: 0,
        max: 6,
        step: 1,
        defaultValue: 2,
        unit: 'mol',
      },
    ],
    objects: [
      {
        id: 'h2-reacted',
        type: 'particleCluster',
        label: 'H₂ Reacted',
        sublabel: '2 mol per cycle',
        color: '#60a5fa',
        position: [-4.2, 1.35, -1.3],
        scale: [1, 1, 1],
        countExpression: '2 * Math.min(Math.floor(molesH2 / 2), molesO2)',
        animationMode: 'collideAndCombine',
        targetPosition: [3.2, 1.35, 0],
        moleculeAtoms: [
          { offset: [-0.14, 0, 0], radius: 0.16, color: '#60a5fa' },
          { offset: [0.14, 0, 0], radius: 0.16, color: '#93c5fd' },
        ],
      },
      {
        id: 'o2-reacted',
        type: 'particleCluster',
        label: 'O₂ Reacted',
        sublabel: '1 mol per cycle',
        color: '#34d399',
        position: [-4.2, 1.35, 1.6],
        scale: [1, 1, 1],
        countExpression: 'Math.min(Math.floor(molesH2 / 2), molesO2)',
        animationMode: 'collideAndCombine',
        targetPosition: [3.2, 1.35, 0],
        moleculeAtoms: [
          { offset: [-0.2, 0, 0], radius: 0.22, color: '#34d399' },
          { offset: [0.2, 0, 0], radius: 0.22, color: '#10b981' },
        ],
      },
      {
        id: 'h2o-product',
        type: 'particleCluster',
        label: 'H₂O Produced',
        sublabel: 'Bent 104.5° product',
        color: '#34d399',
        position: [3.6, 1.4, 0],
        scale: [1, 1, 1],
        countExpression: '2 * Math.min(Math.floor(molesH2 / 2), molesO2)',
        animationMode: 'orbit',
        moleculeAtoms: [
          { offset: [0, 0.06, 0], radius: 0.22, color: '#34d399' },
          { offset: [-0.21, -0.14, 0], radius: 0.13, color: '#60a5fa' },
          { offset: [0.21, -0.14, 0], radius: 0.13, color: '#60a5fa' },
        ],
      },
      {
        id: 'h2-excess',
        type: 'particleCluster',
        label: 'Excess H₂ (Unreacted)',
        sublabel: 'Surplus reactant',
        color: '#f87171',
        highlightColor: '#f87171',
        position: [-4.2, 1.3, -4.0],
        scale: [1, 1, 1],
        countExpression: 'molesH2 - 2 * Math.min(Math.floor(molesH2 / 2), molesO2)',
        highlightCondition: 'molesH2 > 2 * molesO2',
        animationMode: 'oscillate',
        moleculeAtoms: [
          { offset: [-0.14, 0, 0], radius: 0.16, color: '#f87171' },
          { offset: [0.14, 0, 0], radius: 0.16, color: '#fca5a5' },
        ],
      },
      {
        id: 'o2-excess',
        type: 'particleCluster',
        label: 'Excess O₂ (Unreacted)',
        sublabel: 'Surplus reactant',
        color: '#f87171',
        highlightColor: '#f87171',
        position: [-4.2, 1.3, 4.0],
        scale: [1, 1, 1],
        countExpression: 'molesO2 - Math.min(Math.floor(molesH2 / 2), molesO2)',
        highlightCondition: '2 * molesO2 > molesH2',
        animationMode: 'oscillate',
        moleculeAtoms: [
          { offset: [-0.2, 0, 0], radius: 0.22, color: '#f87171' },
          { offset: [0.2, 0, 0], radius: 0.22, color: '#fca5a5' },
        ],
      },
      {
        id: 'reactant-pad',
        type: 'box',
        label: 'Reactant Vessel',
        color: '#1b202b',
        position: [-4.2, 0.08, 0.15],
        scale: [3.2, 0.14, 4.8],
        animationMode: 'static',
      },
      {
        id: 'product-pad',
        type: 'cylinder',
        label: 'Product Chamber',
        color: '#172326',
        position: [3.6, 0.08, 0],
        scale: [2.2, 0.14, 2.2],
        animationMode: 'static',
      },
    ],
    connections: [
      {
        id: 'conn-h2-product',
        fromId: 'h2-reacted',
        toId: 'h2o-product',
        label: '2 mol H₂',
        style: 'flow',
        color: '#60a5fa',
        activeExpression: 'Math.min(Math.floor(molesH2 / 2), molesO2) > 0',
      },
      {
        id: 'conn-o2-product',
        fromId: 'o2-reacted',
        toId: 'h2o-product',
        label: '1 mol O₂',
        style: 'flow',
        color: '#34d399',
        activeExpression: 'Math.min(Math.floor(molesH2 / 2), molesO2) > 0',
      },
    ],
    liveFormulas: [
      {
        id: 'h2o-yield',
        label: 'H₂O Produced',
        expression: '2 * Math.min(Math.floor(molesH2 / 2), molesO2)',
        unit: 'mol',
        statusExpression:
          'Math.min(Math.floor(molesH2 / 2), molesO2) > 0 ? "target" : "trap"',
      },
      {
        id: 'limiting-reagent',
        label: 'Limiting Reagent',
        expression:
          'molesH2 == 0 || molesO2 == 0 ? "None (0 mol input)" : molesH2 < 2 * molesO2 ? "H₂ (Hydrogen)" : molesH2 > 2 * molesO2 ? "O₂ (Oxygen)" : "Balanced (2:1)"',
        statusExpression:
          'molesH2 == 2 * molesO2 && molesH2 > 0 ? "target" : "trap"',
      },
      {
        id: 'excess-h2',
        label: 'Excess H₂ Left',
        expression: 'molesH2 - 2 * Math.min(Math.floor(molesH2 / 2), molesO2)',
        unit: 'mol',
        statusExpression:
          'molesH2 - 2 * Math.min(Math.floor(molesH2 / 2), molesO2) > 0 ? "trap" : "neutral"',
      },
      {
        id: 'excess-o2',
        label: 'Excess O₂ Left',
        expression: 'molesO2 - Math.min(Math.floor(molesH2 / 2), molesO2)',
        unit: 'mol',
        statusExpression:
          'molesO2 - Math.min(Math.floor(molesH2 / 2), molesO2) > 0 ? "trap" : "neutral"',
      },
    ],
  },
};

export const DEMO_INITIAL_MESSAGES: TutorMessage[] = [
  {
    id: 'demo-msg-1',
    role: 'assistant',
    content:
      'Currently loaded at $6\\text{ mol H}_2$ and $2\\text{ mol O}_2$. Notice how $\\text{O}_2$ limits the reaction to $2$ cycles ($4\\text{ mol H}_2\\text{O}$ produced), leaving $2\\text{ mol H}_2$ glowing coral in the excess zone. Drag **Moles of O₂** to $3$ to hit exact stoichiometric balance, or ask a question below.',
    timestamp: '2026-12-06T00:00:00.000Z',
  },
];
