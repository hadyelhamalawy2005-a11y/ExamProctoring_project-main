import { msg, type Msg } from '../i18n/serverMessages';

// The identity documents an administrator provides when creating a student: a National ID card (image plus the number on
// it) and/or a College ID card (image plus the student ID on it). At least one complete pair is required. These checks
// only help the administrator; the backend must validate the files and numbers again on its own.

export const ID_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ID_IMAGE_ACCEPT = ID_IMAGE_TYPES.join(',');
export const ID_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const ID_IMAGE_MAX_MB = ID_IMAGE_MAX_BYTES / (1024 * 1024);
export const ID_NUMBER_MAX = 30;

export interface IdentityValues {
  nationalIdImage: File | null;
  nationalIdNumber: string;
  collegeIdImage: File | null;
  collegeStudentId: string;
}

export const emptyIdentity = (): IdentityValues => ({ nationalIdImage: null, nationalIdNumber: '', collegeIdImage: null, collegeStudentId: '' });

// null when the file is acceptable, otherwise why not (type and size only: the content is never read).
export function validateIdImage(file: File): Msg | null {
  if (!(ID_IMAGE_TYPES as readonly string[]).includes(file.type)) return msg('val.idImageType');
  if (file.size === 0) return msg('val.idImageEmpty');
  if (file.size > ID_IMAGE_MAX_BYTES) return msg('val.idImageSize', { max: ID_IMAGE_MAX_MB });
  return null;
}

// A document counts as selected as soon as its image or its number is filled in; a selected document needs both.
// With nothing selected at all, the section as a whole is reported. Keys: identity (the section), nationalIdImage,
// nationalIdNumber, collegeIdImage, collegeStudentId.
export function validateIdentity(values: IdentityValues): Record<string, Msg> {
  const errors: Record<string, Msg> = {};
  const check = (image: File | null, number: string, imageKey: string, numberKey: string, requiredNumber: Msg, requiredImage: Msg) => {
    const trimmed = number.trim();
    if (image) {
      const problem = validateIdImage(image);
      if (problem) errors[imageKey] = problem;
    } else if (trimmed) {
      errors[imageKey] = requiredImage;
    }
    if (image && !trimmed) errors[numberKey] = requiredNumber;
    else if (trimmed.length > ID_NUMBER_MAX) errors[numberKey] = msg('val.idNumberMax', { max: ID_NUMBER_MAX });
    else if (/[\p{Cc}\p{Cf}]/u.test(trimmed)) errors[numberKey] = msg('val.idNumberInvalid');
  };

  check(values.nationalIdImage, values.nationalIdNumber, 'nationalIdImage', 'nationalIdNumber', msg('val.nationalIdNumberRequired'), msg('val.nationalIdImageRequired'));
  check(values.collegeIdImage, values.collegeStudentId, 'collegeIdImage', 'collegeStudentId', msg('val.collegeIdNumberRequired'), msg('val.collegeIdImageRequired'));

  const anySelected = Boolean(values.nationalIdImage || values.nationalIdNumber.trim() || values.collegeIdImage || values.collegeStudentId.trim());
  if (!anySelected) errors.identity = msg('val.identityRequired');
  return errors;
}

// POST /api/admin/students is multipart/form-data with fullName, academicId, nationalIdNumber (required), the optional
// national ID photo, the optional College ID pair (student id + photo, together) and an optional course to enroll in.
// There is no email field: the server builds it as {academicId}@{university domain}.
export interface NewStudentValues {
  fullName: string;
  academicId: string;
  nationalIdNumber: string;
  subjectId: string | null;
  identity: IdentityValues;
}

export function studentFormData(values: NewStudentValues): FormData {
  const form = new FormData();
  form.append('fullName', values.fullName.trim());
  form.append('academicId', values.academicId.trim());
  form.append('nationalIdNumber', values.nationalIdNumber.trim());
  if (values.identity.nationalIdImage) {
    form.append('nationalIdImage', values.identity.nationalIdImage, values.identity.nationalIdImage.name);
  }
  if (values.identity.collegeIdImage && values.identity.collegeStudentId.trim()) {
    form.append('collegeStudentId', values.identity.collegeStudentId.trim());
    form.append('collegeIdImage', values.identity.collegeIdImage, values.identity.collegeIdImage.name);
  }
  if (values.subjectId) form.append('subjectId', values.subjectId);
  return form;
}

// The National ID number is required on its own now; its photo is optional, and the College ID is a pair.
export function validateNewStudent(values: { fullName: string; academicId: string; nationalIdNumber: string; identity: IdentityValues }): Record<string, Msg> {
  const errors: Record<string, Msg> = {};
  const nationalId = values.nationalIdNumber.trim();
  if (!nationalId) errors.nationalIdNumber = msg('val.nationalIdNumberRequired');
  else if (nationalId.length > ID_NUMBER_MAX) errors.nationalIdNumber = msg('val.idNumberMax', { max: ID_NUMBER_MAX });
  if (values.identity.nationalIdImage) {
    const problem = validateIdImage(values.identity.nationalIdImage);
    if (problem) errors.nationalIdImage = problem;
  }
  const collegeNumber = values.identity.collegeStudentId.trim();
  if (collegeNumber && !values.identity.collegeIdImage) errors.collegeIdImage = msg('val.collegeIdImageRequired');
  if (!collegeNumber && values.identity.collegeIdImage) errors.collegeStudentId = msg('val.collegeIdNumberRequired');
  if (values.identity.collegeIdImage) {
    const problem = validateIdImage(values.identity.collegeIdImage);
    if (problem) errors.collegeIdImage = problem;
  }
  if (!values.academicId.trim()) errors.academicId = msg('val.academicIdRequired');
  return errors;
}
