package com.facebookmini.search.kafka;

import com.facebookmini.common.event.PostSearchAction;
import com.facebookmini.common.event.PostSearchEvent;
import com.facebookmini.search.document.PostDocument;
import com.facebookmini.search.repository.PostSearchRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostSearchConsumerTest {

    @Mock
    private PostSearchRepository postSearchRepository;

    @InjectMocks
    private PostSearchConsumer consumer;

    @Test
    @DisplayName("CREATED indexes new PostDocument with provided or fallback timestamp")
    void consumeCreatedEvent() {
        Instant ts = Instant.parse("2026-06-15T10:00:00Z");
        PostSearchEvent event = new PostSearchEvent(
                "p-1", "u-1", "Tuấn Kiệt", "https://cdn/a.png",
                List.of("https://cdn/1.jpg"), "Xin chào Orbi", "PUBLIC", PostSearchAction.CREATED, ts
        );

        consumer.consumePostEvent(event);

        ArgumentCaptor<PostDocument> captor = ArgumentCaptor.forClass(PostDocument.class);
        verify(postSearchRepository).save(captor.capture());
        PostDocument doc = captor.getValue();
        assertThat(doc.getId()).isEqualTo("p-1");
        assertThat(doc.getAuthorName()).isEqualTo("Tuấn Kiệt");
        assertThat(doc.getMediaUrls()).containsExactly("https://cdn/1.jpg");
        assertThat(doc.getCreatedAt()).isEqualTo(ts);
    }

    @Test
    @DisplayName("UPDATED modifies existing PostDocument fields or upserts when missing")
    void consumeUpdatedEvent_existingAndMissing() {
        PostDocument existing = PostDocument.builder()
                .id("p-2").userId("u-1").content("Old").visibility("PUBLIC").build();
        when(postSearchRepository.findById("p-2")).thenReturn(Optional.of(existing));

        PostSearchEvent updateExisting = new PostSearchEvent(
                "p-2", "u-1", "New Author", "https://cdn/new.png",
                List.of("https://cdn/2.jpg"), "New Content", "FRIENDS_ONLY", PostSearchAction.UPDATED, Instant.now()
        );
        consumer.consumePostEvent(updateExisting);

        assertThat(existing.getContent()).isEqualTo("New Content");
        assertThat(existing.getVisibility()).isEqualTo("FRIENDS_ONLY");
        assertThat(existing.getAuthorName()).isEqualTo("New Author");
        assertThat(existing.getAuthorAvatarUrl()).isEqualTo("https://cdn/new.png");
        assertThat(existing.getMediaUrls()).containsExactly("https://cdn/2.jpg");
        verify(postSearchRepository).save(existing);

        // Missing doc -> upsert fallback
        when(postSearchRepository.findById("p-3")).thenReturn(Optional.empty());
        PostSearchEvent upsert = new PostSearchEvent(
                "p-3", "u-1", "Author", null, List.of(), "Upsert", "PUBLIC", PostSearchAction.UPDATED, null
        );
        consumer.consumePostEvent(upsert);

        verify(postSearchRepository, times(2)).save(any(PostDocument.class));
    }

    @Test
    @DisplayName("DELETED removes document by postId")
    void consumeDeletedEvent() {
        PostSearchEvent event = new PostSearchEvent(
                "p-9", "u-1", null, null, PostSearchAction.DELETED, Instant.now()
        );

        consumer.consumePostEvent(event);

        verify(postSearchRepository).deleteById("p-9");
    }
}
