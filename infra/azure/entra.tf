# Entra ID app registration for sign-in. The front end is a single-page app (SPA):
# it signs in with PKCE and has no client secret. The API accepts tokens issued for this app.
data "azuread_client_config" "current" {}

resource "random_uuid" "scope_access_as_user" {}

resource "azuread_application" "planora" {
  display_name = "Planora"
  owners       = [data.azuread_client_config.current.object_id]

  # Work, school and personal Microsoft accounts can sign in.
  sign_in_audience = "AzureADandPersonalMicrosoftAccount"

  api {
    requested_access_token_version = 2

    oauth2_permission_scope {
      id                         = random_uuid.scope_access_as_user.result
      value                      = "access_as_user"
      type                       = "User"
      enabled                    = true
      admin_consent_display_name = "Use Planora as the signed-in user"
      admin_consent_description  = "Lets the Planora web app call the Planora API for the signed-in user."
      user_consent_display_name  = "Use Planora as you"
      user_consent_description   = "Lets the Planora web app call the Planora API for you."
    }
  }

  single_page_application {
    redirect_uris = [
      "${var.local_dev_origin}/",
      "https://${azurerm_static_web_app.web.default_host_name}/",
    ]
  }

  # The identifier URI is managed by azuread_application_identifier_uri below.
  lifecycle {
    ignore_changes = [identifier_uris]
  }
}

# api://<client id> needs the client id, which exists only after the app is created.
resource "azuread_application_identifier_uri" "planora" {
  application_id = azuread_application.planora.id
  identifier_uri = "api://${azuread_application.planora.client_id}"
}

resource "azuread_service_principal" "planora" {
  client_id = azuread_application.planora.client_id
  owners    = [data.azuread_client_config.current.object_id]
}
