import { splitFullName } from './defaults';
import type { MasterProfile } from './schemas';
import type { ScannedField } from './scanner';

export interface AtsFieldMatch {
  sourceKey: string;
  value: string;
}

function latestEdu(p: MasterProfile) {
  return p.education[0];
}

function latestWork(p: MasterProfile) {
  return p.workHistory.find((w) => w.current) || p.workHistory[0];
}

// Explicit attribute mappings for top ATS platforms (Greenhouse, Lever, Ashby, Workday)
const ATTR_MAP: Record<string, (p: MasterProfile) => string> = {
  // Greenhouse standard IDs & names
  'first_name': (p) => p.firstName?.trim() || splitFullName(p.fullName).firstName,
  'last_name': (p) => p.lastName?.trim() || splitFullName(p.fullName).lastName,
  'job_application[first_name]': (p) => p.firstName?.trim() || splitFullName(p.fullName).firstName,
  'job_application[last_name]': (p) => p.lastName?.trim() || splitFullName(p.fullName).lastName,
  'job_application[email]': (p) => p.email,
  'job_application[phone]': (p) => p.phone,
  'job_application[location]': (p) => p.location,
  'urls[linkedin]': (p) => p.linkedinUrl,
  'urls[github]': (p) => p.githubUrl,
  'urls[portfolio]': (p) => p.portfolioUrl,
  'urls[twitter]': (p) => p.twitterUrl || '',
  'urls[other]': (p) => p.portfolioUrl,

  // Ashby system fields
  '_systemfield_name': (p) => p.fullName?.trim() || `${p.firstName} ${p.lastName}`.trim(),
  '_systemfield_email': (p) => p.email,
  '_systemfield_phone': (p) => p.phone,
  '_systemfield_location': (p) => p.location,

  // Lever data-qa / names
  'name-input': (p) => p.fullName?.trim() || `${p.firstName} ${p.lastName}`.trim(),
  'email-input': (p) => p.email,
  'phone-input': (p) => p.phone,
  'location-input': (p) => p.location,
  'org-input': (p) => p.currentCompany?.trim() || latestWork(p)?.company || '',
  'org': (p) => p.currentCompany?.trim() || latestWork(p)?.company || '',

  // Workday data-automation-id attributes
  'legalnamesection_firstname': (p) => p.firstName?.trim() || splitFullName(p.fullName).firstName,
  'legalnamesection_lastname': (p) => p.lastName?.trim() || splitFullName(p.fullName).lastName,
  'addresssection_city': (p) => p.city?.trim() || p.location.split(',')[0]?.trim() || '',
  'addresssection_postalcode': (p) => p.postalCode?.trim() || '',
  'addresssection_countryregion': (p) => p.state?.trim() || p.location.split(',')[1]?.trim() || '',
  'country': (p) => p.country?.trim() || '',
  'phone-number': (p) => p.phone,
  'phonenumber': (p) => p.phone,
  'email': (p) => p.email,
  'school': (p) => latestEdu(p)?.institution || '',
  'degree': (p) => latestEdu(p)?.degree || '',
  'fieldofstudy': (p) => latestEdu(p)?.fieldOfStudy || '',
  'gpa': (p) => latestEdu(p)?.gpa || '',
  'company': (p) => p.currentCompany?.trim() || latestWork(p)?.company || '',
  'jobtitle': (p) => p.currentTitle?.trim() || latestWork(p)?.title || '',
  'linkedinquestion': (p) => p.linkedinUrl,
};

export function matchAtsSpecificField(
  field: ScannedField,
  profile: MasterProfile,
): AtsFieldMatch | null {
  const keys = [
    field.dataAutomationId,
    field.dataQa,
    field.name,
    field.id,
  ]
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  for (const key of keys) {
    const resolver = ATTR_MAP[key];
    if (resolver) {
      const value = resolver(profile)?.trim();
      if (value) return { sourceKey: key, value };
    }
  }
  return null;
}
