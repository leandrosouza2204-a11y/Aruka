import { STUDENT_EXPERIENCE } from "../features/studentExperienceV2/domain/studentExperienceRouteDecision.js";
import { STUDENT_EXPERIENCE_V2_ROUTES } from "../features/studentExperienceV2/domain/studentExperienceV2Contracts.js";
import { buscarMinhaRotaExperienciaAluno } from "../services/studentExperienceRouteService.js";
import { isProfessionalProfile } from "./professionalAccess.js";

export const PROFESSIONAL_DEFAULT_ROUTE = "/dashboard";
export const STUDENT_DEFAULT_ROUTE = STUDENT_EXPERIENCE_V2_ROUTES.LEGACY;
export const STUDENT_V2_DEFAULT_ROUTE = STUDENT_EXPERIENCE_V2_ROUTES.HOME;

export const NOTIFICATION_LOGIN_ORIGIN = Object.freeze({
  pathname: PROFESSIONAL_DEFAULT_ROUTE,
  search: "?notificacoes=1",
});

export function isNotificationDestination(location) {
  return location?.pathname === NOTIFICATION_LOGIN_ORIGIN.pathname &&
    location.search === NOTIFICATION_LOGIN_ORIGIN.search;
}

export function restoreNotificationDestination(destination, from) {
  return destination === PROFESSIONAL_DEFAULT_ROUTE && isNotificationDestination(from)
    ? PROFESSIONAL_DEFAULT_ROUTE + NOTIFICATION_LOGIN_ORIGIN.search
    : destination;
}

export async function resolverDestinoPosLogin(
  buscarDecisao = buscarMinhaRotaExperienciaAluno,
  buscarPerfil = null,
  { fallbackRoute = PROFESSIONAL_DEFAULT_ROUTE } = {}
) {
  try {
    if (!buscarPerfil) {
      ({ buscarPerfilUsuario: buscarPerfil } = await import("../services/perfisService.js"));
    }

    if (isProfessionalProfile(await buscarPerfil())) return PROFESSIONAL_DEFAULT_ROUTE;
  } catch {
    // A falha ao consultar o perfil nunca concede acesso profissional.
  }

  try {
    const decision = await buscarDecisao();
    if (decision?.experience === STUDENT_EXPERIENCE.PROFESSIONAL) return PROFESSIONAL_DEFAULT_ROUTE;
    if (decision?.experience === STUDENT_EXPERIENCE.V2) return STUDENT_V2_DEFAULT_ROUTE;
    return STUDENT_DEFAULT_ROUTE;
  } catch {
    return fallbackRoute;
  }
}
