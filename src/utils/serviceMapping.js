const SERVICE_ID_BY_NAME = {
  nikah: 4,
  dua: 5,
  janaza: 6,
  'quran khawani': 7,
  'quran teaching': 1001,
  'quranic consultation': 1,
  'islamic counseling': 2,
  'fiqh teaching': 3,
};

export const getSelectedServiceIds = selectedServices =>
  Object.entries(selectedServices)
    .filter(([, isSelected]) => isSelected)
    .map(([name]) => resolveServiceId({ name }));

export const getSelectedServices = (serviceNames, serviceIds, defaults) => {
  if (!Array.isArray(serviceIds)) {
    return { ...defaults };
  }

  const selectedIds = new Set(serviceIds.map(Number));
  return Object.fromEntries(
    serviceNames.map(name => [
      name,
      selectedIds.has(resolveServiceId({ name })),
    ]),
  );
};

export const resolveServiceId = service => {
  if (!service) return 1;

  const rawId = Number(service.id);
  if (Number.isInteger(rawId) && rawId > 0) {
    return rawId;
  }

  const rawName =
    typeof service.name === 'string' ? service.name.trim().toLowerCase() : '';
  const normalizedName = rawName.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

  return SERVICE_ID_BY_NAME[normalizedName] || 1;
};
