package com.facebookmini.friendship.entity;


import com.facebookmini.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.SQLRestriction;

@Entity
@Table(name = "friendships", indexes = {
        @Index(name = "idx_requester_receiver", columnList = "requesterId, receiverId")
})
@Getter
@Setter
@SQLRestriction("deleted = false")
public class Friendship extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @Column(name = "requester_id", nullable = false)
    private String requesterId;

    @Column(name = "receiver_id", nullable = false)
    private String receiverId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FriendshipStatus status = FriendshipStatus.PENDING;

    public static Friendship createInitial(String requesterId, String receiverId) {
        var fs = new Friendship();
        fs.setRequesterId(requesterId);
        fs.setReceiverId(receiverId);
        fs.setStatus(FriendshipStatus.PENDING);
        return fs;
    }

    public void processSendRequest(String newRequesterId, String newReceiverId) {
        this.status.handleSendRequest(this, newRequesterId, newReceiverId);
    }

    public void block(String blockerId, String blockedId) {
        this.status.handleBlock(this, blockerId, blockedId);
    }

    void transitionTo(FriendshipStatus newStatus) {
        this.status = newStatus;
    }
}
