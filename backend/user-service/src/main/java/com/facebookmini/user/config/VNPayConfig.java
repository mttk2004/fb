package com.facebookmini.user.config;

import lombok.Getter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

@Configuration
@Getter
public class VNPayConfig {

    @Value("${application.payment.vnpay.tmn-code:CGXZLS0Z}")
    private String tmnCode;

    @Value("${application.payment.vnpay.hash-secret:XNBCJFAKAZQSGZSSTGUBVOZTPOXZHHVL}")
    private String hashSecret;

    @Value("${application.payment.vnpay.url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
    private String vnpUrl;

    @Value("${application.payment.vnpay.return-url:http://localhost:3000/payment/result}")
    private String returnUrl;

    @Value("${application.payment.vnpay.version:2.1.0}")
    private String version;

    @Value("${application.payment.vnpay.command:pay}")
    private String command;

    @Value("${application.payment.vnpay.currency:VND}")
    private String currency;

    @Value("${application.payment.vnpay.locale:vn}")
    private String locale;
}
