import type { ClinicalCase, InvestigationImage } from '@/types/case';
import type { ClinicalImageAssetKey } from './clinicalImageManifest';

interface ImageSpec {
  assetKey: ClinicalImageAssetKey;
  modality: InvestigationImage['modality'];
  view: string;
  attribution: string;
  sourceUrl: string;
}

const IMG_STEMI_ECG: ImageSpec = {
  assetKey: 'stemi-anterior-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'Displaced · Wikimedia Commons (Public Domain)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:12_Lead_EKG_ST_Elevation_tracing_color_coded.jpg',
};

const IMG_VSD_ECHO: ImageSpec = {
  assetKey: 'vsd-echo',
  modality: 'Echo',
  view: 'Apical colour Doppler echo',
  attribution: 'Wikimedia Commons (Public Domain)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ventricular_Septal_Defect.jpg',
};

const IMG_RBBB_TACHY_ECG: ImageSpec = {
  assetKey: 'rbbb-tachy-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Cardiogram_indicating_right_bundle_branch_block_with_tachycardia.jpg',
};

const IMG_PULM_EDEMA_CXR: ImageSpec = {
  assetKey: 'pulmonary-edema-cxr',
  modality: 'X-Ray',
  view: 'AP upright portable CXR',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:PulmEdema.PNG',
};

const IMG_LBBB_ECG: ImageSpec = {
  assetKey: 'lbbb-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:LBBB2009.JPG',
};

const IMG_LVH_ECG: ImageSpec = {
  assetKey: 'lvh-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Left_ventricular_hypertrophy_with_secondary_repolarization.jpg',
};

const IMG_AORTIC_DISSECTION_CT: ImageSpec = {
  assetKey: 'aortic-dissection-ct',
  modality: 'CT',
  view: 'Axial contrast CT thorax',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:DissectionCT.png',
};

const IMG_AORTIC_DISSECTION_CXR: ImageSpec = {
  assetKey: 'aortic-dissection-cxr',
  modality: 'X-Ray',
  view: 'PA/AP chest radiograph',
  attribution: 'J. Heuser · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:AoDiss_ChestXRay.jpg',
};

const IMG_LOBAR_PNEUMONIA_CXR: ImageSpec = {
  assetKey: 'lobar-pneumonia-cxr',
  modality: 'X-Ray',
  view: 'PA chest radiograph',
  attribution: 'Mikael Häggström, MD · Wikimedia Commons (CC0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:X-ray_of_lobar_pneumonia.jpg',
};

const IMG_RIGHT_EFFUSION_CXR: ImageSpec = {
  assetKey: 'right-effusion-cxr',
  modality: 'X-Ray',
  view: 'PA upright chest radiograph',
  attribution: 'Journal of Medical Case Reports (PMC2987964 · CC BY)',
  sourceUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2987964/',
};

const IMG_EMPYEMA_CT: ImageSpec = {
  assetKey: 'empyema-ct',
  modality: 'CT',
  view: 'Axial contrast CT (teaching example — left-sided)',
  attribution: 'Hellerhoff · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pleuraempyem_mit_angrenzend_konsolidierter_Lunge_66M_-_CT_axial_KM_-_001.jpg',
};

const IMG_PE_CTPA: ImageSpec = {
  assetKey: 'pe-ctpa',
  modality: 'CT',
  view: 'Axial CT pulmonary angiogram',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pulmonary_Embolism.jpg',
};

const IMG_RBBB_PE_ECG: ImageSpec = {
  assetKey: 'rbbb-pe-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Cardiogram_indicating_right_bundle_branch_block.jpg',
};

const IMG_NORMAL_CXR: ImageSpec = {
  assetKey: 'normal-cxr',
  modality: 'X-Ray',
  view: 'PA upright chest radiograph',
  attribution: 'Mikael Häggström, MD · Wikimedia Commons (CC0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg',
};

const IMG_SINUS_TACH_ECG: ImageSpec = {
  assetKey: 'sinus-tach-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'Ewingdo · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:ECG_Sinus_Tachycardia_125_bpm.jpg',
};

const IMG_AFIB_ECG: ImageSpec = {
  assetKey: 'afib-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'Ewingdo · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:ECG_Atrial_Fibrillation_98_bpm.jpg',
};

const IMG_HYPERKALEMIA_ECG: ImageSpec = {
  assetKey: 'hyperkalemia-ecg',
  modality: 'ECG',
  view: '12-lead ECG · 25 mm/s',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:HyperK2014.JPG',
};

const IMG_VARICES_ENDO: ImageSpec = {
  assetKey: 'esophageal-varices-endo',
  modality: 'Endoscopy',
  view: 'Upper GI endoscopy (distal oesophagus)',
  attribution: 'Samir · Wikimedia Commons (Public Domain)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Esophageal_varices_-_wale.jpg',
};

const IMG_GALLSTONES_USG: ImageSpec = {
  assetKey: 'gallstones-usg',
  modality: 'Ultrasound',
  view: 'RUQ transabdominal ultrasound',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gallstones.PNG',
};

const IMG_CBD_STONE_USG: ImageSpec = {
  assetKey: 'cbd-stone-usg',
  modality: 'Ultrasound',
  view: 'RUQ biliary Doppler ultrasound',
  attribution: 'Mikael Häggström, MD · Wikimedia Commons (CC0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ultrasonography_of_common_bile_duct_stone,_with_arrow.jpg',
};

const IMG_ASCITES_USG: ImageSpec = {
  assetKey: 'ascites-usg',
  modality: 'Ultrasound',
  view: 'Bedside abdominal ultrasound',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Auscities.PNG',
};

const IMG_HYDRONEPHROSIS_CT: ImageSpec = {
  assetKey: 'hydronephrosis-ct',
  modality: 'CT',
  view: 'Axial non-contrast CT KUB (teaching example — left kidney)',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Phydronephrosisfromstone.png',
};

const IMG_STROKE_NCCT: ImageSpec = {
  assetKey: 'stroke-ncct',
  modality: 'CT',
  view: 'Axial non-contrast CT head (teaching example — right MCA)',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:ThrombusRtMCAM1Mark.png',
};

const IMG_APPENDICITIS_USG: ImageSpec = {
  assetKey: 'appendicitis-usg',
  modality: 'Ultrasound',
  view: 'Graded-compression RIF ultrasound',
  attribution: 'Drahreg01 · Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:SonoAppendizitis.JPG',
};

const IMG_APPENDICITIS_CT: ImageSpec = {
  assetKey: 'appendicitis-ct-axial',
  modality: 'CT',
  view: 'Axial contrast CT abdomen & pelvis',
  attribution: 'James Heilman, MD · Wikimedia Commons (CC BY-SA 3.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:CAT_scan_demonstrating_acute_appendicitis.jpg',
};

const IMG_SOFT_TISSUE_GAS_XR: ImageSpec = {
  assetKey: 'soft-tissue-gas-xray',
  modality: 'X-Ray',
  view: 'Plain radiograph of lower extremity',
  attribution: 'Wikimedia Commons (CC BY-SA 4.0)',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gas_Gangrene_in_XRay.jpg',
};

/** Maps investigation IDs across the 20 seed cases (+ 5 follow-ups) to verified offline images. */
export const SEED_INVESTIGATION_IMAGES: Readonly<Record<string, ImageSpec>> = {
  // Cardiology
  'stemi-ecg': IMG_STEMI_ECG,
  'vsd-echo': IMG_VSD_ECHO,
  'vsd-ecg': IMG_RBBB_TACHY_ECG,
  'vsd-cxr': IMG_PULM_EDEMA_CXR,
  'adhf-ecg': IMG_LBBB_ECG,
  'adhf-cxr': IMG_PULM_EDEMA_CXR,
  'ad-cta': IMG_AORTIC_DISSECTION_CT,
  'ad-ecg': IMG_LVH_ECG,
  'ad-cxr': IMG_AORTIC_DISSECTION_CXR,

  // Pulmonology
  'cap-cxr': IMG_LOBAR_PNEUMONIA_CXR,
  'emp-cxr': IMG_RIGHT_EFFUSION_CXR,
  'emp-ct': IMG_EMPYEMA_CT,
  'asthma-cxr': IMG_NORMAL_CXR,
  'asthma-ecg': IMG_SINUS_TACH_ECG,
  'pe-ctpa': IMG_PE_CTPA,
  'pe-ecg': IMG_RBBB_PE_ECG,
  'pe-cxr': IMG_NORMAL_CXR,

  // Endocrinology
  'dka-ecg': IMG_HYPERKALEMIA_ECG,
  'edka-cxr': IMG_LOBAR_PNEUMONIA_CXR,
  'ac-ecg': IMG_HYPERKALEMIA_ECG,

  // Gastroenterology
  'ugi-endoscopy': IMG_VARICES_ENDO,
  'ugi-usg': IMG_ASCITES_USG,
  'panc-usg': IMG_GALLSTONES_USG,
  'panc-ecg': IMG_SINUS_TACH_ECG,
  'chol-usg': IMG_CBD_STONE_USG,
  'chol-cxr': IMG_NORMAL_CXR,

  // Infectious Disease
  'dss-usg': IMG_ASCITES_USG,
  'uro-imaging': IMG_HYDRONEPHROSIS_CT,
  'uro-cxr': IMG_NORMAL_CXR,
  'uro-ecg': IMG_SINUS_TACH_ECG,

  // Neurology
  'str-ncct': IMG_STROKE_NCCT,
  'str-ecg': IMG_AFIB_ECG,
  'se-ecg': IMG_SINUS_TACH_ECG,

  // Emergency
  'ts-ecg': IMG_AFIB_ECG,
  'agr-cxr': IMG_NORMAL_CXR,
  'ana-ecg': IMG_SINUS_TACH_ECG,
  'ana-cxr': IMG_NORMAL_CXR,

  // Surgery
  'app-usg': IMG_APPENDICITIS_USG,
  'app-ct': IMG_APPENDICITIS_CT,
  'abs-cxr': IMG_NORMAL_CXR,
  'nf-xray-ct': IMG_SOFT_TISSUE_GAS_XR,
  'nf-ecg': IMG_SINUS_TACH_ECG,
};

/** Attaches verified offline clinical images to matching investigations (non-mutating). */
export function attachSeedImages(c: ClinicalCase): ClinicalCase {
  const updatedInvestigations = c.investigations.map((inv) => {
    const spec = SEED_INVESTIGATION_IMAGES[inv.id];
    if (!spec || inv.image) return inv;
    return {
      ...inv,
      image: {
        assetKey: spec.assetKey,
        modality: spec.modality,
        view: spec.view,
        attribution: spec.attribution,
        sourceUrl: spec.sourceUrl,
        hideReportInitially: true,
      },
    };
  });

  return {
    ...c,
    investigations: updatedInvestigations,
    ...(c.followUp ? { followUp: attachSeedImages(c.followUp) } : {}),
  };
}
