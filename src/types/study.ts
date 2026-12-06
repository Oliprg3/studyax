export type WorkspaceLayoutMode = 'split' | '3d' | 'notes';

export type SceneObjectPrimitive =
  | 'sphere'
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'arrow'
  | 'particleCluster'
  | 'wave'
  | 'plane';

export type SceneAnimationMode =
  | 'static'
  | 'orbit'
  | 'oscillate'
  | 'flowBetween'
  | 'collideAndCombine'
  | 'vectorArrow';

export interface SceneParameter {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: string;
}

export interface MoleculeAtomSpec {
  offset: [number, number, number];
  radius: number;
  color: string;
}

export interface SceneObject {
  id: string;
  type: SceneObjectPrimitive;
  label: string;
  sublabel?: string;
  color: string;
  highlightColor?: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale: [number, number, number];
  countExpression?: string;
  positionExpression?: {
    x?: string;
    y?: string;
    z?: string;
  };
  scaleExpression?: {
    x?: string;
    y?: string;
    z?: string;
  };
  opacityExpression?: string;
  highlightCondition?: string;
  animationMode: SceneAnimationMode;
  targetPosition?: [number, number, number];
  moleculeAtoms?: MoleculeAtomSpec[];
}

export interface SceneConnection {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  style: 'arrow' | 'bond' | 'flow';
  color?: string;
  activeExpression?: string;
}

export interface LiveFormula {
  id: string;
  label: string;
  expression: string;
  unit?: string;
  statusExpression?: string;
}

export interface SceneGraph {
  conceptTitle: string;
  visualMetaphor: string;
  cameraPosition?: [number, number, number];
  parameters: SceneParameter[];
  objects: SceneObject[];
  connections: SceneConnection[];
  liveFormulas: LiveFormula[];
}

export interface MisconceptionItem {
  id: string;
  title: string;
  examTrap: string;
  realityAndWhy: string;
}

export interface ExamTrickItem {
  id: string;
  title: string;
  formulaLatex?: string;
  condition: string;
  shortcut: string;
  unitTrap?: string;
}

export interface ChapterStudyPayload {
  chapterId: string;
  summaryMarkdown: string;
  misconceptions: MisconceptionItem[];
  examTricks: ExamTrickItem[];
  sceneGraph: SceneGraph;
}

export interface ChapterNode {
  id: string;
  chapterNumber: string;
  title: string;
  subtopics: string[];
  subjectDomain: string;
  completed: boolean;
}

export interface StudyDocument {
  id: string;
  documentTitle: string;
  fileName: string;
  uploadedAt: string;
  isDemo?: boolean;
  serverFileUri?: string;
  chapters: ChapterNode[];
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}
