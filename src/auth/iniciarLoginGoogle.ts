import type { NavigateFunction } from "react-router";
import {
  buildGoogleAuthorizeUrl,
  checkCognitoReachability,
  isCognitoConfigured,
} from "./cognitoAuth";

/** Inicia el login con Google en Cognito (Authorization Code + PKCE); ante un fallo navega a /auth/error. */
export async function iniciarLoginGoogle(navigate: NavigateFunction): Promise<void> {
  try {
    if (!isCognitoConfigured()) {
      navigate("/auth/error?reason=config_missing");
      return;
    }
    if (!(await checkCognitoReachability(2500))) {
      navigate("/auth/error?reason=connection_failed");
      return;
    }
    window.location.assign(await buildGoogleAuthorizeUrl());
  } catch {
    navigate("/auth/error?reason=connection_failed");
  }
}
