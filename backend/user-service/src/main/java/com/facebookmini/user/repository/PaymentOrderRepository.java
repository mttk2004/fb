package com.facebookmini.user.repository;

import com.facebookmini.user.entity.PaymentOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentOrderRepository extends JpaRepository<PaymentOrder, String> {

    Optional<PaymentOrder> findByOrderCode(Long orderCode);

    List<PaymentOrder> findByUserIdOrderByCreatedAtDesc(String userId);

    Optional<PaymentOrder> findFirstByUserIdAndStatusOrderByCreatedAtDesc(String userId, String status);
}
