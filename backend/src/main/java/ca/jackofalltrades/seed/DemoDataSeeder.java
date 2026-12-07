package ca.jackofalltrades.seed;

import ca.jackofalltrades.auth.Business;
import ca.jackofalltrades.auth.BusinessRepository;
import ca.jackofalltrades.channels.ChannelService;
import ca.jackofalltrades.expensetags.ExpenseTagService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * With the "demo" profile, makes sure the demo business from contract §2 exists, and fills in
 * whatever sample data it is missing ({@link DemoSampleData}). Records a demo account already
 * has, like the live one's, are never edited or deleted. This runs on every startup of the
 * deployed sites, so sample data that can't be added is logged and skipped: it never stops the
 * app from starting.
 */
@Component
@Profile("demo")
public class DemoDataSeeder implements ApplicationRunner {

    public static final String DEMO_NAME = "Demo Business";
    public static final String DEMO_EMAIL = "demo@jackofalltrades.test";
    public static final String DEMO_PASSWORD = "ChangeMe123!";

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private final BusinessRepository businesses;
    private final PasswordEncoder passwordEncoder;
    private final ChannelService channelService;
    private final ExpenseTagService expenseTagService;
    private final DemoSampleData sampleData;
    private final TransactionTemplate transaction;

    public DemoDataSeeder(BusinessRepository businesses, PasswordEncoder passwordEncoder,
            ChannelService channelService, ExpenseTagService expenseTagService, DemoSampleData sampleData,
            PlatformTransactionManager transactionManager) {
        this.businesses = businesses;
        this.passwordEncoder = passwordEncoder;
        this.channelService = channelService;
        this.expenseTagService = expenseTagService;
        this.sampleData = sampleData;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /**
     * The account is created in its own transaction, so it is saved before the sample data, which
     * has its own (see {@link DemoSampleData#addWhereEmpty}) and is rolled back as a whole if it fails.
     */
    @Override
    public void run(ApplicationArguments args) {
        Business demo = transaction.execute(
                status -> businesses.findByEmail(DEMO_EMAIL).orElseGet(this::createDemoBusiness));
        try {
            if (sampleData.addWhereEmpty(demo.getId())) {
                log.info("Added sample data to {}", DEMO_EMAIL);
            }
        } catch (RuntimeException e) {
            log.warn("Couldn't add sample data to {}; starting without it", DEMO_EMAIL, e);
        }
    }

    private Business createDemoBusiness() {
        Business demo = businesses.save(new Business(DEMO_NAME, DEMO_EMAIL, passwordEncoder.encode(DEMO_PASSWORD)));
        channelService.createStarterChannels(demo.getId());
        expenseTagService.createStarterTags(demo.getId());
        log.info("Created demo business {}", DEMO_EMAIL);
        return demo;
    }
}
