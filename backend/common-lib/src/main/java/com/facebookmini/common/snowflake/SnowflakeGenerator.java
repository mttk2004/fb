package com.facebookmini.common.snowflake;

import org.hibernate.engine.spi.SharedSessionContractImplementor;
import org.hibernate.generator.BeforeExecutionGenerator;
import org.hibernate.generator.EventType;
import org.hibernate.generator.GeneratorCreationContext;
import org.hibernate.id.factory.spi.CustomIdGeneratorCreationContext;

import java.lang.reflect.Member;
import java.util.EnumSet;

/**
 * Generator thực thi trước lệnh INSERT trong Hibernate 6 để gán Snowflake ID.
 */
public class SnowflakeGenerator implements BeforeExecutionGenerator {

    private final SnowflakeIdGenerator snowflakeIdGenerator = SnowflakeIdGenerator.getInstance();

    public SnowflakeGenerator() {
    }

    public SnowflakeGenerator(SnowflakeGenerated config, Member member, CustomIdGeneratorCreationContext context) {
    }

    public SnowflakeGenerator(SnowflakeGenerated config, Member member, GeneratorCreationContext context) {
    }

    public SnowflakeGenerator(SnowflakeGenerated config, Member member) {
    }

    @Override
    public Object generate(SharedSessionContractImplementor session, Object owner, Object currentValue, EventType eventType) {
        if (currentValue != null) {
            String strVal = currentValue.toString().trim();
            if (!strVal.isEmpty()) {
                return strVal;
            }
        }
        return snowflakeIdGenerator.nextIdStr();
    }

    @Override
    public EnumSet<EventType> getEventTypes() {
        return EnumSet.of(EventType.INSERT);
    }
}
