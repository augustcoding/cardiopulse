/**
 * Pure TypeScript manifest of bundled clinical image asset keys -> filenames
 * inside `assets/clinical-images/`. Kept separate from `clinicalImages.ts` so
 * Node/tsx scripts (like `scripts/selftest.ts`) can validate asset keys and
 * on-disk files without importing binary images through Metro `require()`.
 */
export const CLINICAL_IMAGE_FILES = {
  'afib-ecg': 'afib-ecg.jpg',
  'aortic-dissection-ct': 'aortic-dissection-ct.png',
  'aortic-dissection-cxr': 'aortic-dissection-cxr.jpg',
  'appendicitis-ct-axial': 'appendicitis-ct-axial.jpg',
  'appendicitis-usg': 'appendicitis-usg.jpg',
  'ascites-usg': 'ascites-usg.png',
  'cbd-stone-usg': 'cbd-stone-usg.jpg',
  'empyema-ct': 'empyema-ct.jpg',
  'esophageal-varices-endo': 'esophageal-varices-endo.jpg',
  'gallstones-usg': 'gallstones-usg.png',
  'hydronephrosis-ct': 'hydronephrosis-ct.png',
  'hyperkalemia-ecg': 'hyperkalemia-ecg.jpg',
  'lbbb-ecg': 'lbbb-ecg.jpg',
  'lobar-pneumonia-cxr': 'lobar-pneumonia-cxr-alt.jpg',
  'lvh-ecg': 'lvh-ecg.jpg',
  'normal-cxr': 'normal-cxr.jpg',
  'pe-ctpa': 'pe-ctpa-alt.jpg',
  'pulmonary-edema-cxr': 'pulmonary-edema-cxr.png',
  'rbbb-tachy-ecg': 'rbbb-tachy-ecg.jpg',
  'right-effusion-cxr': 'right-effusion-2.png',
  'rbbb-pe-ecg': 's1q3t3-wiki.jpg',
  'sinus-tach-ecg': 'sinus-tach-ecg.jpg',
  'soft-tissue-gas-xray': 'soft-tissue-gas-xray.jpg',
  'stemi-anterior-ecg': 'stemi-anterior-ecg.jpg',
  'stroke-ncct': 'stroke-ncct.png',
  'vsd-echo': 'vsd-echo.jpg',
} as const satisfies Record<string, string>;

export type ClinicalImageAssetKey = keyof typeof CLINICAL_IMAGE_FILES;
