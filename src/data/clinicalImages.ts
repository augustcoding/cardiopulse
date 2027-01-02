import type { ImageSourcePropType } from 'react-native';

import type { InvestigationImage } from '@/types/case';
import type { ClinicalImageAssetKey } from './clinicalImageManifest';

/**
 * Static Metro `require()` map for offline-bundled open-license clinical images.
 * Every key mirrors `CLINICAL_IMAGE_FILES` in `clinicalImageManifest.ts`.
 */
export const CLINICAL_IMAGE_ASSETS: Readonly<Record<ClinicalImageAssetKey, ImageSourcePropType>> = {
  'afib-ecg': require('../../assets/clinical-images/afib-ecg.jpg'),
  'aortic-dissection-ct': require('../../assets/clinical-images/aortic-dissection-ct.png'),
  'aortic-dissection-cxr': require('../../assets/clinical-images/aortic-dissection-cxr.jpg'),
  'appendicitis-ct-axial': require('../../assets/clinical-images/appendicitis-ct-axial.jpg'),
  'appendicitis-usg': require('../../assets/clinical-images/appendicitis-usg.jpg'),
  'ascites-usg': require('../../assets/clinical-images/ascites-usg.png'),
  'cbd-stone-usg': require('../../assets/clinical-images/cbd-stone-usg.jpg'),
  'empyema-ct': require('../../assets/clinical-images/empyema-ct.jpg'),
  'esophageal-varices-endo': require('../../assets/clinical-images/esophageal-varices-endo.jpg'),
  'gallstones-usg': require('../../assets/clinical-images/gallstones-usg.png'),
  'hydronephrosis-ct': require('../../assets/clinical-images/hydronephrosis-ct.png'),
  'hyperkalemia-ecg': require('../../assets/clinical-images/hyperkalemia-ecg.jpg'),
  'lbbb-ecg': require('../../assets/clinical-images/lbbb-ecg.jpg'),
  'lobar-pneumonia-cxr': require('../../assets/clinical-images/lobar-pneumonia-cxr-alt.jpg'),
  'lvh-ecg': require('../../assets/clinical-images/lvh-ecg.jpg'),
  'normal-cxr': require('../../assets/clinical-images/normal-cxr.jpg'),
  'pe-ctpa': require('../../assets/clinical-images/pe-ctpa-alt.jpg'),
  'pulmonary-edema-cxr': require('../../assets/clinical-images/pulmonary-edema-cxr.png'),
  'rbbb-tachy-ecg': require('../../assets/clinical-images/rbbb-tachy-ecg.jpg'),
  'right-effusion-cxr': require('../../assets/clinical-images/right-effusion-2.png'),
  'rbbb-pe-ecg': require('../../assets/clinical-images/s1q3t3-wiki.jpg'),
  'sinus-tach-ecg': require('../../assets/clinical-images/sinus-tach-ecg.jpg'),
  'soft-tissue-gas-xray': require('../../assets/clinical-images/soft-tissue-gas-xray.jpg'),
  'stemi-anterior-ecg': require('../../assets/clinical-images/stemi-anterior-ecg.jpg'),
  'stroke-ncct': require('../../assets/clinical-images/stroke-ncct.png'),
  'vsd-echo': require('../../assets/clinical-images/vsd-echo.jpg'),
};

/** Resolves either an offline bundled `assetKey` or a remote HTTPS `url` to an RN Image source. */
export function resolveClinicalImageSource(image: InvestigationImage): ImageSourcePropType | null {
  if (image.assetKey && image.assetKey in CLINICAL_IMAGE_ASSETS) {
    return CLINICAL_IMAGE_ASSETS[image.assetKey as ClinicalImageAssetKey];
  }
  if (image.url && /^https?:\/\//i.test(image.url.trim())) {
    return { uri: image.url.trim() };
  }
  return null;
}
