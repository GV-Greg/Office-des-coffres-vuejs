import axios from 'axios';
import { hasBypassAccess, isMaintenanceError, reportMaintenance } from '@/use/useMaintenance';

let API_URL = "";
if(import.meta.env.PROD) {
    API_URL = import.meta.env.VITE_API_ENDPOINT_PROD
} else if(import.meta.env.DEV) {
    API_URL = import.meta.env.VITE_API_ENDPOINT_DEV
}

// Délai d'attente borné : axios n'en a aucun par défaut, et une requête sans réponse laissait un
// bouton tourner indéfiniment. Cas réel (29/09/2026) : en prod, la couche d'hébergement retient
// les réponses 429 du limiteur Laravel sans jamais les rendre. Au-delà du délai, l'appelant
// reçoit une erreur sans `response` et affiche son message réseau habituel.
export const HTTP_TIMEOUT_MS = 20000

export const http = axios.create({
    baseURL: API_URL,
    timeout: HTTP_TIMEOUT_MS,
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }
})

// Mode maintenance (use/useMaintenance.js) : l'API répond 503 `maintenance` à tout appel quand
// l'Office est fermé. Le site affiche alors sa page de maintenance. Un administrateur qui a tapé le secret sur cette
// page a reçu de l'API un cookie HttpOnly (maintenanceProbe.tryBypass) : le navigateur ne l'envoie qu'avec
// `withCredentials`, donc SEULEMENT pour lui — les autres appels restent sans identifiants, comme avant.
http.interceptors.request.use((config) => {
    if (hasBypassAccess()) config.withCredentials = true
    return config
})

http.interceptors.response.use(
    (response) => response,
    (error) => {
        if (isMaintenanceError(error)) reportMaintenance(error)
        return Promise.reject(error)
    }
)

// Le panneau d'administration Blade est servi par le même backend que l'API,
// juste sans le préfixe /api/v1 (ex. https://odc-admin.creacube.be/dashboard).
export const ADMIN_ORIGIN = API_URL ? new URL(API_URL).origin : ''