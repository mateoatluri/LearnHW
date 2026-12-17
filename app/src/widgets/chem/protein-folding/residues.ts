export const RESIDUES = {
  A: { name: 'Alanine', code: 'Ala', polar: false, side: 'CH₃', detail: 'A small methyl group.' },
  R: { name: 'Arginine', code: 'Arg', polar: true, side: '(CH₂)₃–NH–C(=NH₂⁺)–NH₂', detail: 'The guanidinium group is usually positively charged near neutral pH.' },
  N: { name: 'Asparagine', code: 'Asn', polar: true, side: 'CH₂–C(=O)–NH₂', detail: 'The amide can form hydrogen bonds with water.' },
  D: { name: 'Aspartate', code: 'Asp', polar: true, side: 'CH₂–COO⁻', detail: 'The side-chain carboxylate is usually negatively charged near neutral pH.' },
  C: { name: 'Cysteine', code: 'Cys', polar: true, side: 'CH₂–SH', detail: 'Two cysteine side chains can form a covalent disulfide bond under suitable conditions.' },
  E: { name: 'Glutamate', code: 'Glu', polar: true, side: '(CH₂)₂–COO⁻', detail: 'The side-chain carboxylate is usually negatively charged near neutral pH.' },
  Q: { name: 'Glutamine', code: 'Gln', polar: true, side: '(CH₂)₂–C(=O)–NH₂', detail: 'The amide can form hydrogen bonds with water.' },
  G: { name: 'Glycine', code: 'Gly', polar: false, side: 'H', detail: 'Its side chain is a hydrogen atom. Its alpha carbon has two hydrogens and is achiral.' },
  H: { name: 'Histidine', code: 'His', polar: true, side: 'CH₂–imidazol-4-yl', detail: 'The imidazole ring can gain or lose a proton around mildly acidic to near-neutral pH.' },
  I: { name: 'Isoleucine', code: 'Ile', polar: false, side: 'CH(CH₃)–CH₂–CH₃', detail: 'A branched hydrocarbon side chain.' },
  L: { name: 'Leucine', code: 'Leu', polar: false, side: 'CH₂–CH(CH₃)₂', detail: 'A branched hydrocarbon side chain.' },
  K: { name: 'Lysine', code: 'Lys', polar: true, side: '(CH₂)₄–NH₃⁺', detail: 'The terminal amino group is usually positively charged near neutral pH.' },
  M: { name: 'Methionine', code: 'Met', polar: false, side: '(CH₂)₂–S–CH₃', detail: 'The sulfur is part of a thioether.' },
  F: { name: 'Phenylalanine', code: 'Phe', polar: false, side: 'CH₂–phenyl', detail: 'The aromatic phenyl group is mostly nonpolar.' },
  P: { name: 'Proline', code: 'Pro', polar: false, side: '(CH₂)₃ back to backbone N', detail: 'The side chain loops back to the amino nitrogen to form a five-membered ring.' },
  S: { name: 'Serine', code: 'Ser', polar: true, side: 'CH₂–OH', detail: 'The hydroxyl group can form hydrogen bonds with water.' },
  T: { name: 'Threonine', code: 'Thr', polar: true, side: 'CH(OH)–CH₃', detail: 'The hydroxyl group can form hydrogen bonds with water.' },
  W: { name: 'Tryptophan', code: 'Trp', polar: false, side: 'CH₂–indol-3-yl', detail: 'Its large aromatic side chain has a hydrogen-bond donor and is grouped as nonpolar for this lesson.' },
  Y: { name: 'Tyrosine', code: 'Tyr', polar: true, side: 'CH₂–(4-hydroxyphenyl)', detail: 'Its aromatic ring has a polar hydroxyl group.' },
  V: { name: 'Valine', code: 'Val', polar: false, side: 'CH(CH₃)₂', detail: 'A branched hydrocarbon side chain.' },
} as const

export type Residue = keyof typeof RESIDUES
export const AMINO_ACIDS = (Object.keys(RESIDUES) as Residue[]).sort((a, b) =>
  RESIDUES[a].name.localeCompare(RESIDUES[b].name),
)
export const MIN_LENGTH = 10
export const MAX_LENGTH = 100
export const PAGE_SIZE = 20
export const DEFAULT_SEQUENCE = Array.from('MLSDEDFKAVFGMTRSAFANLPLWKQQNLKKEKGLF') as Residue[]
export const PRESETS = {
  villin: { title: 'Chicken villin HP36', sequence: DEFAULT_SEQUENCE },
  mixed: { title: 'Mixed side chains', sequence: Array.from('MLSDVFKAETGMTRSAFANLPLWKQQNLKE') as Residue[] },
  blocks: { title: 'Clustered side chains', sequence: Array.from('AVILFWMLAIVDENSEKRQSTAVILFWML') as Residue[] },
  disulfide: {
    title: 'Disulfide demo',
    sequence: Array.from('AVLSCGSTCFKVQN') as Residue[],
    disulfides: [[4, 8]] as const,
  },
}
export type Preset = keyof typeof PRESETS | 'custom'

function shuffle<T>(values: T[]) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const current = values[i]
    values[i] = values[j]
    values[j] = current
  }
  return values
}

export function shuffleSequence(sequence: Residue[]) {
  return shuffle([...sequence])
}

export function composeSequence(length: number, polarCount: number) {
  const options = AMINO_ACIDS.filter(code => RESIDUES[code].polar)
  const others = AMINO_ACIDS.filter(code => !RESIDUES[code].polar)
  return shuffle(Array.from({ length }, (_, i) => {
    const pool = i < polarCount ? options : others
    return pool[Math.floor(Math.random() * pool.length)]
  }))
}
