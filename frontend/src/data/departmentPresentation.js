const departmentPresentation = [
  {
    slug: 'cardiology',
    name: 'Cardiology',
    description: 'Heart and circulation care, from preventive health to specialist assessment.',
    specialties: ['Preventive cardiology', 'Cardiac rehabilitation', 'Heart health assessment'],
    icon: 'heart',
  },
  {
    slug: 'dermatology',
    name: 'Dermatology',
    description: 'Care and guidance for skin health, conditions and ongoing wellbeing.',
    specialties: ['General dermatology', 'Skin health', 'Patient education'],
    icon: 'sparkles',
  },
  {
    slug: 'general-medicine',
    name: 'General Medicine',
    description: 'Primary and adult medical care, including preventive and long-term support.',
    specialties: ['Adult wellness', 'Preventive health', 'Chronic condition support'],
    icon: 'stethoscope',
  },
  {
    slug: 'neurology',
    name: 'Neurology',
    description: 'Assessment and care for the brain, spine and nervous system.',
    specialties: ['Neurological assessment', 'Headache care', 'Movement disorders'],
    icon: 'brain',
  },
  {
    slug: 'orthopedics',
    name: 'Orthopedics',
    description: 'Support for bones, joints, mobility and musculoskeletal recovery.',
    specialties: ['Joint care', 'Sports injuries', 'Mobility and rehabilitation'],
    icon: 'bone',
  },
  {
    slug: 'pediatrics',
    name: 'Pediatrics',
    description: 'Healthcare for infants, children and adolescents, with family-centred support.',
    specialties: ['Child wellness', 'Newborn care', 'Growth and development'],
    icon: 'baby',
  },
];

function normalizeDepartmentName(value) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function getDepartmentPresentation(name) {
  const key = normalizeDepartmentName(name);
  return departmentPresentation.find(
    (department) => normalizeDepartmentName(department.name) === key,
  ) || {
    description: `Explore hospitals offering ${name}.`,
    specialties: [],
    icon: 'stethoscope',
  };
}
