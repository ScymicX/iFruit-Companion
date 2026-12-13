from homeassistant import config_entries
import voluptuous as vol


class Flow(config_entries.ConfigFlow, domain="ifruit_companion"):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id("ifruit_companion")
        self._abort_if_unique_id_configured()
        if user_input is None:
            return self.async_show_form(step_id="user", data_schema=vol.Schema({}))
        return self.async_create_entry(title="iFruit Companion", data={})
