import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import {
  PET_SPECIES_LABELS,
  PET_SPECIES_OPTIONS,
  useCreatePet,
  useDeletePet,
  useOwnPets,
  useSetPetDeceased,
  useSetPetActive,
  useUpdatePet,
  useUploadPetPhoto,
  type Pet,
  type PetSpecies,
} from '@pfotennetz/supabase';
import { TASSO_PHONE_NUMBER } from '@pfotennetz/shared';
import {
  ActionButton,
  AppHeader,
  Card,
  EmptyText,
  ErrorBox,
  InfoRow,
  LoadingView,
  SectionTitle,
  appFonts,
  usePalette,
} from '../../components/ui';
import { ImageViewer, ImageViewerButton, useImageViewer } from '../../components/image-viewer';

function calculateAge(birthDate: string | null): number | null {
  if (birthDate === null) return null;
  const birth = new Date(`${birthDate}T00:00:00`);
  if (!Number.isFinite(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const birthdayPassed =
    today.getMonth() > birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
  if (!birthdayPassed) age -= 1;
  return age >= 0 ? age : null;
}

function PetCard({
  pet,
  onEdit,
  onOpenPhoto,
}: {
  pet: Pet;
  onEdit: (pet: Pet) => void;
  onOpenPhoto: (url: string, label: string) => void;
}) {
  const c = usePalette();
  const speciesLabel =
    (PET_SPECIES_OPTIONS as readonly string[]).includes(pet.species) &&
    pet.species in PET_SPECIES_LABELS
      ? PET_SPECIES_LABELS[pet.species as PetSpecies]
      : pet.species;

  return (
    <Card>
      <Pressable
        accessibilityHint="Doppeltippen, um das Tier zu bearbeiten"
        accessibilityLabel={`${pet.name} bearbeiten`}
        accessibilityRole="button"
        onPress={() => onEdit(pet)}
        style={styles.petHeader}
      >
        <View style={[styles.petAvatar, { backgroundColor: c.primaryFixed }]}>
          {pet.avatar_url !== null ? (
            <Image
              accessible={false}
              source={{ uri: pet.avatar_url }}
              style={styles.petAvatarImage}
            />
          ) : (
            <Text style={styles.petAvatarEmoji}>{pet.species === 'cat' ? '🐱' : '🐶'}</Text>
          )}
        </View>
        <View style={styles.petHeaderMain}>
          <Text style={[styles.petName, { color: c.onSurface }]}>{pet.name}</Text>
          <Text style={[styles.petSpecies, { color: c.onSurfaceVariant }]}>
            {speciesLabel}
            {pet.is_deceased ? ' · verstorben' : pet.is_active ? '' : ' · pausiert'}
          </Text>
          {pet.avatar_url !== null ? (
            <ImageViewerButton
              label={`Foto von ${pet.name}`}
              onOpen={onOpenPhoto}
              text="Foto anzeigen"
              url={pet.avatar_url}
            />
          ) : null}
        </View>
      </Pressable>
      {pet.breed !== null ? <InfoRow label="Rasse" value={pet.breed} /> : null}
      {pet.color !== null ? <InfoRow label="Farbe" value={pet.color} /> : null}
      {pet.tasso_number !== null ? <InfoRow label="Tasso-Nummer" value={pet.tasso_number} /> : null}
      {pet.special_needs !== null ? <InfoRow label="Besonderes" value={pet.special_needs} /> : null}
      <ActionButton
        title="Notfallkarte"
        variant="secondary"
        onPress={() => {
          router.push({ pathname: '/pet/[petId]/emergency', params: { petId: pet.id } });
        }}
      />
      {calculateAge(pet.birth_date) !== null ? (
        <InfoRow
          label="Alter"
          value={`${calculateAge(pet.birth_date)} ${calculateAge(pet.birth_date) === 1 ? 'Jahr' : 'Jahre'}`}
        />
      ) : null}
    </Card>
  );
}

export default function PetsScreen() {
  const c = usePalette();
  const { editPetId, new: newPet } = useLocalSearchParams<{ editPetId?: string; new?: string }>();
  const petsQuery = useOwnPets();
  const createPet = useCreatePet();
  const updatePet = useUpdatePet();
  const deletePet = useDeletePet();
  const uploadPhoto = useUploadPetPhoto();
  const setActive = useSetPetActive();
  const setDeceased = useSetPetDeceased();
  const imageViewer = useImageViewer();

  const [showForm, setShowForm] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | null>(null);
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<PetSpecies>('dog');
  const [breed, setBreed] = useState('');
  const [color, setColor] = useState('');
  const [specialNeeds, setSpecialNeeds] = useState('');
  const [microchipNumber, setMicrochipNumber] = useState('');
  const [tassoNumber, setTassoNumber] = useState('');
  const [insurancePolicy, setInsurancePolicy] = useState('');
  const [vetClinic, setVetClinic] = useState('');
  const [vetPhone, setVetPhone] = useState('');
  const [medications, setMedications] = useState('');
  const [allergies, setAllergies] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthDay, setBirthDay] = useState('');
  const [formHint, setFormHint] = useState<string | null>(null);

  const pets = petsQuery.data ?? [];
  const pending = createPet.isPending || updatePet.isPending || deletePet.isPending;

  const selectPetPhoto = async () => {
    if (editingPet === null) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const fileData = await new File(asset.uri).arrayBuffer();
    setEditingPet((current) =>
      current === null ? current : { ...current, avatar_url: asset.uri }
    );
    uploadPhoto.mutate({
      petId: editingPet.id,
      fileData,
      contentType: asset.mimeType ?? 'image/jpeg',
    });
  };

  const openEditForm = (pet: Pet) => {
    setEditingPet(pet);
    setName(pet.name);
    setSpecies(pet.species as PetSpecies);
    setBreed(pet.breed ?? '');
    setColor(pet.color ?? '');
    setSpecialNeeds(pet.special_needs ?? '');
    setMicrochipNumber(pet.microchip_number ?? '');
    setTassoNumber(pet.tasso_number ?? '');
    setInsurancePolicy(pet.insurance_policy ?? '');
    setVetClinic(pet.vet_clinic ?? '');
    setVetPhone(pet.vet_phone ?? '');
    setMedications(Array.isArray(pet.medications) ? pet.medications.join(', ') : '');
    setAllergies(pet.allergies?.join(', ') ?? '');
    setBirthYear(pet.birth_date?.slice(0, 4) ?? '');
    setBirthMonth(pet.birth_date?.slice(5, 7).replace(/^0/, '') ?? '');
    setBirthDay(pet.birth_date?.slice(8, 10).replace(/^0/, '') ?? '');
    setFormHint(null);
    setShowForm(true);
  };

  useEffect(() => {
    if (editPetId === undefined || editingPet !== null || petsQuery.isPending) return;
    const pet = (petsQuery.data ?? []).find((candidate) => candidate.id === editPetId);
    if (pet !== undefined) openEditForm(pet);
  }, [editPetId, editingPet, petsQuery.data, petsQuery.isPending]);

  // The first-run assistant deep links here with ?new=1 to open the empty form.
  const handledNewParam = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (newPet !== '1' || handledNewParam.current === newPet) return;
    handledNewParam.current = newPet;
    setShowForm(true);
  }, [newPet]);

  const closeForm = () => {
    setShowForm(false);
    setEditingPet(null);
    setName('');
    setBreed('');
    setColor('');
    setSpecialNeeds('');
    setMicrochipNumber('');
    setTassoNumber('');
    setInsurancePolicy('');
    setVetClinic('');
    setVetPhone('');
    setMedications('');
    setAllergies('');
    setBirthYear('');
    setBirthMonth('');
    setBirthDay('');
    setFormHint(null);
  };

  const handleCreate = () => {
    if (name.trim().length < 2) {
      setFormHint('Bitte gib einen Namen mit mindestens zwei Zeichen ein.');
      return;
    }
    setFormHint(null);
    const year = birthYear.trim();
    const month = birthMonth.trim() === '' ? '01' : birthMonth.trim().padStart(2, '0');
    const day = birthDay.trim() === '' ? '01' : birthDay.trim().padStart(2, '0');
    if (year !== '' && !/^\d{4}$/.test(year)) {
      setFormHint('Bitte gib ein vierstelliges Geburtsjahr ein.');
      return;
    }
    if (
      year !== '' &&
      (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31)
    ) {
      setFormHint('Bitte prüfe Monat und Tag des Geburtsdatums.');
      return;
    }
    const input = {
      name: name.trim(),
      species,
      breed: breed.trim() === '' ? null : breed.trim(),
      color: color.trim() === '' ? null : color.trim(),
      specialNeeds: specialNeeds.trim() === '' ? null : specialNeeds.trim(),
      birthDate: year === '' ? null : `${year}-${month}-${day}`,
      microchipNumber,
      tassoNumber,
      insurancePolicy,
      vetClinic,
      vetPhone,
      medications: medications
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      allergies: allergies
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    };
    if (editingPet === null) {
      createPet.mutate(input, { onSuccess: closeForm });
    } else {
      updatePet.mutate({ ...input, petId: editingPet.id }, { onSuccess: closeForm });
    }
  };

  const confirmDelete = () => {
    if (editingPet === null) return;
    const pet = editingPet;
    Alert.alert(
      `${pet.name} löschen?`,
      'Das Tierprofil wird dauerhaft entfernt – einschließlich Foto und Notfallkarte. Diese Aktion lässt sich nicht rückgängig machen.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => {
            deletePet.mutate(pet.id, { onSuccess: closeForm });
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.surface }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader title="Meine Haustiere" subtitle="Profile, Bedürfnisse und Betreuungsstatus." />

        {petsQuery.isPending ? (
          <LoadingView label="Tiere werden geladen …" />
        ) : petsQuery.isError ? (
          <ErrorBox
            message={`Tiere konnten nicht geladen werden: ${petsQuery.error.message}`}
            onRetry={() => {
              void petsQuery.refetch();
            }}
          />
        ) : (
          <>
            {pets.length === 0 ? (
              <Card>
                <EmptyText>
                  Noch keine Tiere eingetragen. Lege dein erstes Tier an, um Betreuungen anfragen zu
                  können.
                </EmptyText>
              </Card>
            ) : (
              pets.map((pet) => (
                <PetCard
                  key={pet.id}
                  pet={pet}
                  onEdit={openEditForm}
                  onOpenPhoto={imageViewer.open}
                />
              ))
            )}

            {showForm ? (
              <Card>
                <SectionTitle>
                  {editingPet === null ? 'Neues Tier' : 'Tier bearbeiten'}
                </SectionTitle>
                {editingPet !== null ? (
                  <>
                    <View style={[styles.detailPhoto, { backgroundColor: c.primaryFixed }]}>
                      {editingPet.avatar_url !== null ? (
                        <Image
                          accessible={false}
                          source={{ uri: editingPet.avatar_url }}
                          style={styles.detailPhotoImage}
                        />
                      ) : (
                        <Text style={styles.detailPhotoEmoji}>
                          {editingPet.species === 'cat' ? '🐱' : '🐶'}
                        </Text>
                      )}
                    </View>
                    {editingPet.avatar_url !== null ? (
                      <ImageViewerButton
                        label={`Foto von ${editingPet.name}`}
                        onOpen={imageViewer.open}
                        style={styles.detailPhotoButton}
                        text="Foto anzeigen"
                        url={editingPet.avatar_url}
                      />
                    ) : null}
                    <ActionButton
                      title="Bild auswählen"
                      variant="secondary"
                      pending={uploadPhoto.isPending}
                      disabled={pending}
                      onPress={() => {
                        void selectPetPhoto();
                      }}
                    />
                    {uploadPhoto.isError ? (
                      <ErrorBox
                        message={`Bild konnte nicht gespeichert werden: ${uploadPhoto.error.message}`}
                      />
                    ) : null}
                    <View style={styles.statusSwitchRow}>
                      <View style={styles.deceasedLabel}>
                        <Text style={[styles.deceasedTitle, { color: c.onSurface }]}>
                          Aktiv für Aufträge
                        </Text>
                        <Text style={[styles.deceasedHint, { color: c.onSurfaceVariant }]}>
                          Pausieren oder reaktivieren
                        </Text>
                      </View>
                      <Switch
                        accessibilityLabel={`${editingPet.name} für Aufträge aktiv`}
                        disabled={pending || setActive.isPending || editingPet.is_deceased}
                        onValueChange={(value) => {
                          setActive.mutate(
                            { petId: editingPet.id, isActive: value },
                            { onSuccess: (updated) => setEditingPet(updated) }
                          );
                        }}
                        thumbColor={editingPet.is_active ? c.secondary : c.surfaceContainerLowest}
                        trackColor={{ false: c.outlineVariant, true: c.secondaryContainer }}
                        value={editingPet.is_active}
                      />
                    </View>
                    <View style={styles.statusSwitchRow}>
                      <View style={styles.deceasedLabel}>
                        <Text style={[styles.deceasedTitle, { color: c.onSurface }]}>
                          Verstorben
                        </Text>
                        <Text style={[styles.deceasedHint, { color: c.onSurfaceVariant }]}>
                          Nicht mehr für Aufträge verfügbar
                        </Text>
                      </View>
                      <Switch
                        accessibilityLabel={`${editingPet.name} als verstorben markieren`}
                        disabled={pending || setDeceased.isPending}
                        onValueChange={(value) => {
                          setDeceased.mutate(
                            { petId: editingPet.id, isDeceased: value },
                            { onSuccess: (updated) => setEditingPet(updated) }
                          );
                        }}
                        thumbColor={editingPet.is_deceased ? c.primary : c.surfaceContainerLowest}
                        trackColor={{ false: c.outlineVariant, true: c.primaryFixed }}
                        value={editingPet.is_deceased}
                      />
                    </View>
                    {setActive.isError ? (
                      <ErrorBox
                        message={`Status konnte nicht geändert werden: ${setActive.error.message}`}
                      />
                    ) : null}
                    {setDeceased.isError ? (
                      <ErrorBox
                        message={`Status konnte nicht geändert werden: ${setDeceased.error.message}`}
                      />
                    ) : null}
                  </>
                ) : null}
                <Text style={[styles.label, { color: c.onSurface }]}>Name</Text>
                <TextInput
                  accessibilityLabel="Name des Tieres"
                  autoCapitalize="words"
                  editable={!pending}
                  onChangeText={setName}
                  placeholder="z. B. Bella"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={name}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Tierart</Text>
                <View style={styles.chipRow}>
                  {PET_SPECIES_OPTIONS.map((option) => {
                    const selected = option === species;
                    return (
                      <Pressable
                        key={option}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        disabled={pending}
                        onPress={() => {
                          setSpecies(option);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selected ? c.primary : c.surfaceContainerHigh,
                            opacity: pending ? 0.6 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.chipText, { color: selected ? c.onPrimary : c.onSurface }]}
                        >
                          {PET_SPECIES_LABELS[option]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.label, { color: c.onSurface }]}>Rasse (optional)</Text>
                <TextInput
                  accessibilityLabel="Rasse, optional"
                  editable={!pending}
                  onChangeText={setBreed}
                  placeholder="z. B. Labrador"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={breed}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Farbe (optional)</Text>
                <TextInput
                  accessibilityLabel="Farbe, optional"
                  editable={!pending}
                  onChangeText={setColor}
                  placeholder="z. B. Braun"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={color}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Besonderes (optional)</Text>
                <TextInput
                  accessibilityLabel="Besonderes, optional"
                  editable={!pending}
                  multiline
                  onChangeText={setSpecialNeeds}
                  onSubmitEditing={handleCreate}
                  placeholder="Medikamente, Allergien, Hinweise"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    styles.multiline,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={specialNeeds}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Geburtsjahr (optional)</Text>
                <TextInput
                  accessibilityLabel="Geburtsjahr, optional"
                  editable={!pending}
                  keyboardType="number-pad"
                  maxLength={4}
                  onChangeText={setBirthYear}
                  placeholder="z. B. 2020"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={birthYear}
                />
                <View style={styles.birthDateRow}>
                  <View style={styles.birthDateField}>
                    <Text style={[styles.smallLabel, { color: c.onSurfaceVariant }]}>Monat</Text>
                    <TextInput
                      accessibilityLabel="Geburtsmonat, optional"
                      editable={!pending}
                      keyboardType="number-pad"
                      maxLength={2}
                      onChangeText={setBirthMonth}
                      placeholder="optional"
                      placeholderTextColor={c.placeholder}
                      style={[
                        styles.input,
                        {
                          backgroundColor: c.surfaceContainerLow,
                          borderColor: c.outlineVariant,
                          color: c.onSurface,
                        },
                      ]}
                      value={birthMonth}
                    />
                  </View>
                  <View style={styles.birthDateField}>
                    <Text style={[styles.smallLabel, { color: c.onSurfaceVariant }]}>Tag</Text>
                    <TextInput
                      accessibilityLabel="Geburtstag, optional"
                      editable={!pending}
                      keyboardType="number-pad"
                      maxLength={2}
                      onChangeText={setBirthDay}
                      placeholder="optional"
                      placeholderTextColor={c.placeholder}
                      style={[
                        styles.input,
                        {
                          backgroundColor: c.surfaceContainerLow,
                          borderColor: c.outlineVariant,
                          color: c.onSurface,
                        },
                      ]}
                      value={birthDay}
                    />
                  </View>
                </View>
                <Text style={[styles.label, { color: c.onSurface }]}>Chipnummer (optional)</Text>
                <TextInput
                  accessibilityLabel="Chipnummer, optional"
                  editable={!pending}
                  onChangeText={setMicrochipNumber}
                  placeholder="z. B. 276..."
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={microchipNumber}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Tasso-Nummer (optional)</Text>
                <TextInput
                  accessibilityLabel="Tasso-Nummer, optional"
                  editable={!pending}
                  onChangeText={setTassoNumber}
                  placeholder="Registrierungsnummer bei Tasso"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={tassoNumber}
                />
                <Text style={[styles.tassoHint, { color: c.onSurfaceVariant }]}>
                  Tasso-Telefon für alle Tiere: {TASSO_PHONE_NUMBER}
                </Text>
                <Text style={[styles.label, { color: c.onSurface }]}>
                  Medikamente (kommagetrennt)
                </Text>
                <TextInput
                  accessibilityLabel="Medikamente, kommagetrennt"
                  editable={!pending}
                  onChangeText={setMedications}
                  placeholder="z. B. Apoquel 16 mg"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    styles.multiline,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={medications}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>
                  Allergien (kommagetrennt)
                </Text>
                <TextInput
                  accessibilityLabel="Allergien, kommagetrennt"
                  editable={!pending}
                  onChangeText={setAllergies}
                  placeholder="z. B. Huhn, Gräser"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={allergies}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>
                  Tierarztpraxis (optional)
                </Text>
                <TextInput
                  accessibilityLabel="Tierarztpraxis, optional"
                  editable={!pending}
                  onChangeText={setVetClinic}
                  placeholder="Name der Praxis"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={vetClinic}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>
                  Tierarzt-Telefon (optional)
                </Text>
                <TextInput
                  accessibilityLabel="Tierarzt-Telefonnummer, optional"
                  editable={!pending}
                  keyboardType="phone-pad"
                  onChangeText={setVetPhone}
                  placeholder="Telefonnummer"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={vetPhone}
                />
                <Text style={[styles.label, { color: c.onSurface }]}>Versicherung (optional)</Text>
                <TextInput
                  accessibilityLabel="Versicherungsnummer, optional"
                  editable={!pending}
                  onChangeText={setInsurancePolicy}
                  placeholder="Versicherungsnummer"
                  placeholderTextColor={c.placeholder}
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.surfaceContainerLow,
                      borderColor: c.outlineVariant,
                      color: c.onSurface,
                    },
                  ]}
                  value={insurancePolicy}
                />
                {formHint !== null ? (
                  <Text
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    style={[styles.hint, { color: c.warningText }]}
                  >
                    {formHint}
                  </Text>
                ) : null}
                {createPet.isError || updatePet.isError ? (
                  <ErrorBox
                    message={`Speichern fehlgeschlagen: ${(createPet.error ?? updatePet.error)?.message ?? 'Unbekannter Fehler'}`}
                  />
                ) : null}
                <ActionButton
                  title={editingPet === null ? 'Tier speichern' : 'Änderungen speichern'}
                  pending={pending}
                  onPress={handleCreate}
                />
                <ActionButton
                  title="Abbrechen"
                  variant="secondary"
                  disabled={pending}
                  onPress={() => {
                    closeForm();
                  }}
                />
                {editingPet !== null ? (
                  <>
                    <ActionButton
                      title="Tier löschen"
                      variant="danger"
                      pending={deletePet.isPending}
                      disabled={pending}
                      onPress={confirmDelete}
                    />
                    {deletePet.isError ? (
                      <ErrorBox message={`Löschen fehlgeschlagen: ${deletePet.error.message}`} />
                    ) : null}
                  </>
                ) : null}
              </Card>
            ) : (
              <ActionButton
                title="Tier hinzufügen"
                onPress={() => {
                  setEditingPet(null);
                  setName('');
                  setSpecies('dog');
                  setBreed('');
                  setColor('');
                  setSpecialNeeds('');
                  setMicrochipNumber('');
                  setTassoNumber('');
                  setInsurancePolicy('');
                  setVetClinic('');
                  setVetPhone('');
                  setMedications('');
                  setAllergies('');
                  setBirthYear('');
                  setBirthMonth('');
                  setBirthDay('');
                  setFormHint(null);
                  setShowForm(true);
                }}
              />
            )}

            <ActionButton
              title="Daten aktualisieren"
              variant="secondary"
              pending={petsQuery.isFetching}
              disabled={petsQuery.isFetching}
              onPress={() => {
                void petsQuery.refetch();
              }}
            />
          </>
        )}
      </ScrollView>
      <ImageViewer target={imageViewer.target} onClose={imageViewer.close} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  label: {
    fontFamily: appFonts.bold,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: appFonts.regular,
    fontSize: 15,
  },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  tassoHint: { fontFamily: appFonts.regular, fontSize: 12, lineHeight: 18, marginTop: 6 },
  hint: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 20, marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  chipText: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  petHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  petAvatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petAvatarEmoji: { fontSize: 28 },
  petAvatarImage: { width: '100%', height: '100%', borderRadius: 18 },
  detailPhoto: {
    width: 120,
    height: 120,
    borderRadius: 24,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  detailPhotoImage: { width: '100%', height: '100%' },
  detailPhotoButton: { alignSelf: 'center', marginBottom: 10 },
  detailPhotoEmoji: { fontSize: 58 },
  petHeaderMain: { flex: 1 },
  petName: { fontFamily: appFonts.extrabold, fontSize: 18, lineHeight: 24 },
  petSpecies: { fontFamily: appFonts.regular, fontSize: 13, lineHeight: 18, marginTop: 2 },
  deceasedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#dec0b744',
  },
  statusSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#dec0b744',
  },
  deceasedLabel: { flex: 1 },
  deceasedTitle: { fontFamily: appFonts.bold, fontSize: 13, lineHeight: 18 },
  deceasedHint: { fontFamily: appFonts.regular, fontSize: 11, lineHeight: 16, marginTop: 2 },
  birthDateRow: { flexDirection: 'row', gap: 12 },
  birthDateField: { flex: 1 },
  smallLabel: { fontFamily: appFonts.semibold, fontSize: 11, lineHeight: 16, marginBottom: 4 },
});
