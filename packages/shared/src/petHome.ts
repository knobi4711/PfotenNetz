/**
 * Human label for the place where the caller's pets live.
 *
 * Up to three active pets: `Zuhause von Bello, Luna und Mimi`.
 * Without pets or with four and more pets the generic `Zuhause meiner Tiere` is
 * used, because a list of names would not fit into headings, buttons and map popups.
 */
export interface PetHomePet {
  name: string;
  /** Inactive pets do not shape the label. */
  is_active?: boolean | null;
  /** Deceased pets never shape the label. */
  is_deceased?: boolean | null;
}

export const GENERIC_PET_HOME_LABEL = 'Zuhause meiner Tiere';

function joinPetNames(names: readonly string[]): string {
  return names.reduce((sentence, name, index) => {
    if (index === 0) return name;
    if (index === names.length - 1) return `${sentence} und ${name}`;
    return `${sentence}, ${name}`;
  }, '');
}

export function petHomeLabel(pets: readonly PetHomePet[]): string {
  const names = pets
    .filter((pet) => pet.is_active !== false && pet.is_deceased !== true)
    .map((pet) => pet.name.trim())
    .filter((name) => name.length > 0);

  if (names.length >= 1 && names.length <= 3) return `Zuhause von ${joinPetNames(names)}`;
  return GENERIC_PET_HOME_LABEL;
}
