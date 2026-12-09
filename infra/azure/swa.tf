# The front end: Static Web Apps, Free tier. Region: see var.swa_location.
resource "azurerm_static_web_app" "web" {
  name                = "${var.project}-web"
  location            = var.swa_location
  resource_group_name = azurerm_resource_group.main.name
  sku_tier            = "Free"
  sku_size            = "Free"
  tags                = local.tags
}
