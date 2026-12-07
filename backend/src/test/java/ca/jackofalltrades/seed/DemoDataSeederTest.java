package ca.jackofalltrades.seed;

import static ca.jackofalltrades.seed.DemoDataSeeder.DEMO_EMAIL;
import static ca.jackofalltrades.seed.DemoDataSeeder.DEMO_NAME;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import ca.jackofalltrades.PostgresTestBase;
import ca.jackofalltrades.auth.Business;
import ca.jackofalltrades.auth.BusinessRepository;
import ca.jackofalltrades.channels.ChannelService;
import ca.jackofalltrades.expensetags.ExpenseTagService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * The demo seeder, which runs on every startup of the deployed sites (tests don't use the demo
 * profile, so it is built here by hand). It must never stop the app from starting.
 */
class DemoDataSeederTest extends PostgresTestBase {

    @Autowired
    private BusinessRepository businesses;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ChannelService channelService;

    @Autowired
    private ExpenseTagService expenseTagService;

    @Autowired
    private DemoSampleData sampleData;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcClient jdbcClient;

    @BeforeEach
    void removeTheDemoAccount() {
        jdbcClient.sql("DELETE FROM businesses WHERE email = :email").param("email", DEMO_EMAIL).update();
    }

    private void runSeeder() {
        new DemoDataSeeder(businesses, passwordEncoder, channelService, expenseTagService, sampleData,
                transactionManager).run(null);
    }

    private int count(String table, int businessId) {
        return jdbcClient.sql("SELECT count(*) FROM " + table + " WHERE business_id = :b")
                .param("b", businessId).query(Integer.class).single();
    }

    @Test
    void createsTheDemoAccountWithSampleData() {
        runSeeder();

        int demo = businesses.findByEmail(DEMO_EMAIL).orElseThrow().getId();
        assertThat(count("channels", demo)).isEqualTo(ChannelService.STARTER_CHANNELS.size());
        assertThat(count("items", demo)).isEqualTo(8);
        assertThat(count("markets", demo)).isEqualTo(3);
    }

    @Test
    void startsWithoutSampleDataIfItCantBeAdded() {
        // A demo account with no sales channels, so the sample sales can't be recorded.
        int demo = businesses.save(new Business(DEMO_NAME, DEMO_EMAIL, passwordEncoder.encode("unused"))).getId();

        assertThatCode(this::runSeeder).doesNotThrowAnyException();

        // What was added before the failure is rolled back, not left half done.
        assertThat(count("items", demo)).isZero();
        assertThat(count("expenses", demo)).isZero();
        assertThat(count("discounts", demo)).isZero();
    }
}
