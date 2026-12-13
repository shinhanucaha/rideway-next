export const roles = {
  rider: { label: 'Rider', login: '/login', signup: '/signup', home: '/home', riding: '/riding' },
  captain: { label: 'Captain', login: '/captain-login', signup: '/captain-signup', home: '/captain-home', riding: '/captain-riding' },
};

export const vehicles = {
  car: { label: 'Car', base: 50, perKm: 15, perMinute: 3 },
  moto: { label: 'Motorcycle', base: 20, perKm: 8, perMinute: 1.5 },
  auto: { label: 'Auto rickshaw', base: 30, perKm: 10, perMinute: 2 },
};

export function authCollections(role: Role) {
  return {
    user: `rideway_${role}_users`,
    account: `rideway_${role}_accounts`,
    session: `rideway_${role}_sessions`,
    verification: `rideway_${role}_verifications`,
  };
}

export type Role = keyof typeof roles;
export type VehicleType = keyof typeof vehicles;
export const vehicleTypes = Object.keys(vehicles) as VehicleType[];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && Object.hasOwn(roles, value);
}

export function isVehicleType(value: unknown): value is VehicleType {
  return typeof value === 'string' && Object.hasOwn(vehicles, value);
}

export const authPath = (role: Role) => `/api/auth/${role}`;
export const authCookiePrefix = (role: Role) => `rideway-${role}`;
