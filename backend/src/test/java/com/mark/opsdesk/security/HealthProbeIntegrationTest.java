package com.mark.opsdesk.security;

import com.mark.opsdesk.IntegrationTestBase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.actuate.health.HealthEndpointGroups;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class HealthProbeIntegrationTest extends IntegrationTestBase {

	@Autowired
	private HealthEndpointGroups healthGroups;

	@ParameterizedTest
	@ValueSource(strings = {"/actuator/health/liveness", "/actuator/health/readiness"})
	void probesArePublic(String path) throws Exception {
		mockMvc.perform(get(path))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"))
				.andExpect(jsonPath("$.components").doesNotExist());
	}

	@Test
	void otherHealthPathsRemainProtected() throws Exception {
		mockMvc.perform(get("/actuator/health/db"))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void onlyReadinessDependsOnTheDatabase() {
		assertThat(healthGroups.get("liveness").isMember("db")).isFalse();
		assertThat(healthGroups.get("readiness").isMember("db")).isTrue();
	}
}
